#include <cmath>
#include <cstdio>
#include <cerrno>
#include <sys/stat.h>
#import <zlib.h>
#import <Network/Network.h>
#import <AVFoundation/AVFoundation.h>
#import <CommonCrypto/CommonDigest.h>
#import <CoreMedia/CoreMedia.h>
#import <MediaPlayer/MediaPlayer.h>
#import <React/RCTInvalidating.h>
#import <React/RCTUtils.h>
#import <ReactCodegen/GStudyNativeSpec/GStudyNativeSpec.h>
#import <UIKit/UIKit.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

// The generated Swift header also declares SceneDelegate, so Clang needs its superclass first.
#import <React-RCTAppDelegate/RCTDefaultReactNativeFactoryDelegate.h>
#import "GStudy-Swift.h"

static const NSUInteger AudioMaxBytes = 3 * 1024 * 1024;
static const NSUInteger RecordingMaxBytes = 2 * 1024 * 1024;
static const NSUInteger BackupMaxBytes = 100 * 1024 * 1024;
static const NSTimeInterval RecordingLimit = 60;
static const NSUInteger QueueLookaheadCount = 6;
static const NSTimeInterval QueueRepeatDelaySeconds = 5.0;
// Only the Reader article player issues this session prefix (material-audio/hook.ts).
static NSString *const BackgroundMaterialSessionPrefix = @"material-audio-background-";

static NSURL *AudioDirectory(void)
{
  NSURL *support = [NSFileManager.defaultManager URLsForDirectory:NSApplicationSupportDirectory
                                                        inDomains:NSUserDomainMask].firstObject;
  return [support URLByAppendingPathComponent:@"reference-audio" isDirectory:YES];
}

static NSURL *AudioFile(NSString *fileId)
{
  if (![[NSUUID alloc] initWithUUIDString:fileId] || ![fileId isEqualToString:fileId.lowercaseString]) {
    return nil;
  }
  return [AudioDirectory() URLByAppendingPathComponent:[fileId stringByAppendingPathExtension:@"wav"]];
}

static NSURL *RecordingDirectory(void)
{
  return [AudioDirectory().URLByDeletingLastPathComponent URLByAppendingPathComponent:@"recordings" isDirectory:YES];
}

static NSURL *RecordingFile(NSString *fileId, BOOL pending)
{
  if (![[NSUUID alloc] initWithUUIDString:fileId] || ![fileId isEqualToString:fileId.lowercaseString]) {
    return nil;
  }
  return [RecordingDirectory() URLByAppendingPathComponent:
      [fileId stringByAppendingString:pending ? @".pending.m4a" : @".m4a"]];
}

static NSString *AudioChecksum(NSData *data)
{
  unsigned char digest[CC_SHA256_DIGEST_LENGTH];
  CC_SHA256(data.bytes, (CC_LONG)data.length, digest);
  NSMutableString *hex = [NSMutableString stringWithCapacity:2 * CC_SHA256_DIGEST_LENGTH];
  for (NSUInteger i = 0; i < CC_SHA256_DIGEST_LENGTH; i++) {
    [hex appendFormat:@"%02x", (unsigned int)digest[i]];
  }
  return hex;
}

static NSString *AudioJSON(NSDictionary *object)
{
  NSData *data = [NSJSONSerialization dataWithJSONObject:object options:0 error:nullptr];
  return [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
}

// A release URL is pinned by the bundled descriptor. Redirects may change only
// to GitHub's asset host; never carry cookies or authorization across hosts.
static BOOL DictionaryHTTPSURL(NSURL *url) {
  return url && [url.scheme.lowercaseString isEqualToString:@"https"] &&
    !url.user.length && !url.password.length && !url.fragment.length &&
    (!url.port || url.port.integerValue == 443);
}
static BOOL DictionaryReleaseURL(NSURL *url) {
  if (!DictionaryHTTPSURL(url) || ![url.host.lowercaseString isEqualToString:@"github.com"] || url.query.length) return NO;
  NSRegularExpression *pattern = [NSRegularExpression regularExpressionWithPattern:@"^/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/releases/download/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$" options:0 error:nil];
  return [pattern numberOfMatchesInString:url.path options:0 range:NSMakeRange(0, url.path.length)] == 1;
}

// Reject truncated/concatenated/trailing streams and enforce the output cap
// while inflating, before any bytes can be promoted into a live pack.
static BOOL ExtractDictionaryGzip(NSString *source, NSString *destination, NSUInteger limit, BOOL (^canceled)(void)) {
  FILE *input = fopen(source.fileSystemRepresentation, "rb");
  if (!input) return NO;
  FILE *output = fopen(destination.fileSystemRepresentation, "wbx");
  if (!output) { fclose(input); return NO; }
  z_stream stream = {};
  BOOL initialized = inflateInit2(&stream, MAX_WBITS + 16) == Z_OK;
  BOOL valid = NO;
  unsigned char compressed[32768], plain[32768];
  NSUInteger written = 0;
  if (initialized) {
    BOOL stopped = NO;
    while (!stopped && !canceled()) {
      size_t count = fread(compressed, 1, sizeof(compressed), input);
      if (count == 0) break;
      stream.next_in = compressed; stream.avail_in = (uInt)count;
      do {
        if (canceled()) { stopped = YES; break; }
        stream.next_out = plain; stream.avail_out = sizeof(plain);
        int result = inflate(&stream, Z_NO_FLUSH);
        NSUInteger produced = sizeof(plain) - stream.avail_out;
        if (produced > limit - written || fwrite(plain, 1, produced, output) != produced) { stopped = YES; break; }
        written += produced;
        if (result == Z_STREAM_END) {
          valid = !stream.avail_in && fgetc(input) == EOF && !ferror(input) && written > 0;
          stopped = YES; break;
        }
        if (result == Z_BUF_ERROR && !stream.avail_in) break;
        if (result != Z_OK) { stopped = YES; break; }
      } while (stream.avail_in || stream.avail_out == 0);
    }
    inflateEnd(&stream);
  }
  valid = valid && !canceled() && !ferror(input) && fflush(output) == 0;
  if (fclose(output) != 0) valid = NO;
  fclose(input);
  if (!valid) [NSFileManager.defaultManager removeItemAtPath:destination error:nil];
  return valid;
}

// Streams a pinned HTTPS response with an owner-specific redirect policy and byte limit.
@interface GStudyBoundedFileTransfer : NSObject <NSURLSessionDataDelegate>
@property(nonatomic, readonly) BOOL running;
@property(atomic, assign) BOOL extracting;
@property(atomic, assign) BOOL canceled;
@property(nonatomic, copy) BOOL (^redirectPolicy)(NSURL *);
@property(nonatomic, assign) BOOL wifiOnly;
@property(nonatomic, assign) BOOL exactLength;
@property(nonatomic, assign) NSTimeInterval timeoutSeconds;
@property(nonatomic, assign) NSTimeInterval idleTimeoutSeconds;
@property(atomic, assign) NSUInteger transferredBytes;
- (void)extract:(NSString *)source destination:(NSString *)destination limit:(NSUInteger)limit resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject;
- (void)start:(NSURL *)url destination:(NSString *)destination limit:(NSUInteger)limit resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject;
- (void)cancel;
@end

@implementation GStudyBoundedFileTransfer {
  NSURLSession *_session;
  NSURLSessionDataTask *_task;
  NSFileHandle *_file;
  NSString *_path;
  NSUInteger _limit;
  NSUInteger _written;
  BOOL _failed;
  NSUInteger _redirects;
  NSURL *_initialURL;
  RCTPromiseResolveBlock _resolve;
  RCTPromiseRejectBlock _reject;
}
- (BOOL)running { return _task != nil || self.extracting; }
- (void)start:(NSURL *)url destination:(NSString *)destination limit:(NSUInteger)limit resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  _initialURL = url; _redirects = 0; self.canceled = NO;
  _path = [destination copy]; _limit = limit; _written = 0; _failed = NO; _resolve = [resolve copy]; _reject = [reject copy];
  if (![NSFileManager.defaultManager createFileAtPath:_path contents:nil attributes:nil]) {
    _reject(@"storage", self.exactLength ? @"Offline model staging unavailable" : @"Dictionary staging unavailable", nil);
    _reject = nil;
    _resolve = nil;
    return;
  }
  _file = [NSFileHandle fileHandleForWritingAtPath:_path];
  if (!_file) { _reject(@"storage", @"Dictionary staging unavailable", nil); _reject = nil; _resolve = nil; return; }
  NSOperationQueue *queue = [NSOperationQueue new]; queue.maxConcurrentOperationCount = 1;
  NSURLSessionConfiguration *configuration = NSURLSessionConfiguration.ephemeralSessionConfiguration;
  configuration.timeoutIntervalForRequest = 30;
  configuration.timeoutIntervalForResource = self.exactLength ? 30 + limit / (128.0 * 1024) : 180;
  if (self.exactLength) {
    configuration.timeoutIntervalForRequest = 15;
    configuration.allowsCellularAccess = !self.wifiOnly;
    configuration.allowsExpensiveNetworkAccess = !self.wifiOnly;
  }
  if (self.timeoutSeconds > 0) {
    configuration.timeoutIntervalForRequest = self.timeoutSeconds;
    configuration.timeoutIntervalForResource = self.timeoutSeconds;
  }
  if (self.idleTimeoutSeconds > 0) configuration.timeoutIntervalForRequest = self.idleTimeoutSeconds;
  configuration.HTTPCookieStorage = nil; configuration.HTTPShouldSetCookies = NO; configuration.URLCredentialStorage = nil;
  _session = [NSURLSession sessionWithConfiguration:configuration delegate:self delegateQueue:queue];
  NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:url];
  [request setValue:@"identity" forHTTPHeaderField:@"Accept-Encoding"];
  _task = [_session dataTaskWithRequest:request]; [_task resume];
}
- (void)extract:(NSString *)source destination:(NSString *)destination limit:(NSUInteger)limit resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  self.canceled = NO; self.extracting = YES;
  NSOperationQueue *worker = [NSOperationQueue new]; worker.maxConcurrentOperationCount = 1;
  [worker addOperationWithBlock:^{
    BOOL valid = ExtractDictionaryGzip(source, destination, limit, ^BOOL { return self.canceled; });
    self.extracting = NO;
    if (valid) resolve(nil); else reject(@"invalid", @"Dictionary gzip extraction failed", nil);
  }];
}
- (void)cancel { self.canceled = YES; [_task cancel]; }
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request completionHandler:(void (^)(NSURLRequest *))completionHandler {
  NSURL *url = request.URL;
  BOOL host = self.redirectPolicy ? self.redirectPolicy(url) :
    ([url.host.lowercaseString isEqualToString:@"release-assets.githubusercontent.com"] ||
    ([url.host.lowercaseString isEqualToString:@"github.com"] && [url.path isEqualToString:_initialURL.path]));
  if (++_redirects > 5 || !DictionaryHTTPSURL(url) || !host || self.canceled) { _failed = YES; completionHandler(nil); return; }
  NSMutableURLRequest *clean = [NSMutableURLRequest requestWithURL:url];
  [clean setValue:@"identity" forHTTPHeaderField:@"Accept-Encoding"];
  completionHandler(clean);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveResponse:(NSURLResponse *)response completionHandler:(void (^)(NSURLSessionResponseDisposition))completionHandler {
  NSHTTPURLResponse *http = (NSHTTPURLResponse *)response;
  NSString *encoding = [http isKindOfClass:NSHTTPURLResponse.class] ? [http valueForHTTPHeaderField:@"Content-Encoding"] : nil;
  if ((encoding.length && ![encoding.lowercaseString isEqualToString:@"identity"]) || ![http isKindOfClass:NSHTTPURLResponse.class] || http.statusCode != 200 || (response.expectedContentLength >= 0 && (unsigned long long)response.expectedContentLength > _limit)) { _failed = YES; completionHandler(NSURLSessionResponseCancel); return; }
  completionHandler(NSURLSessionResponseAllow);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveData:(NSData *)data {
  if (data.length > _limit - _written) { _failed = YES; [task cancel]; return; }
  @try { [_file writeData:data]; _written += data.length; self.transferredBytes = _written; } @catch (NSException *exception) { _failed = YES; [task cancel]; }
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error {
  @try {
    if (self.exactLength && !error && !_failed && _written == _limit && !self.canceled) [_file synchronizeFile];
    [_file closeFile];
  } @catch (NSException *exception) {
    _failed = YES;
  }
  _file = nil;
  BOOL failed = error || _failed || (self.exactLength && (_written != _limit || self.canceled));
  if (failed) [NSFileManager.defaultManager removeItemAtPath:_path error:nil];
  RCTPromiseResolveBlock resolve = _resolve;
  RCTPromiseRejectBlock reject = _reject;
  _resolve = nil;
  _reject = nil;
  _task = nil;
  [_session finishTasksAndInvalidate];
  _session = nil;
  if (failed && reject) {
    reject(@"storage", self.exactLength ? @"Offline model download failed" : @"Dictionary download failed", self.exactLength ? nil : error);
  } else if (resolve) {
    resolve(nil);
  }
}
@end

static NSString *OfflineModelRoot(void)
{
  NSFileManager *files = NSFileManager.defaultManager;
  NSURL *support = [[files URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject URLByResolvingSymlinksInPath];
  if (!support) return nil;
  NSURL *root = [support URLByAppendingPathComponent:@"offline-models" isDirectory:YES];
  if (![files createDirectoryAtURL:root withIntermediateDirectories:YES attributes:nil error:nil]) return nil;
  struct stat info;
  if (lstat(root.fileSystemRepresentation, &info) != 0 || !S_ISDIR(info.st_mode)) return nil;
  if (![root setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:nil]) return nil;
  return root.path;
}

static BOOL OfflineModelToken(NSString *value)
{
  if (!value.length) return NO;
  return [value rangeOfString:@"\\A[A-Za-z0-9][A-Za-z0-9._-]{0,127}\\z" options:NSRegularExpressionSearch].location != NSNotFound;
}

static NSString *OfflineModelOwner(NSString *name, NSString *prefix)
{
  if (![name hasPrefix:prefix] || name.length <= prefix.length + 33) return nil;
  NSString *id = [name substringWithRange:NSMakeRange(prefix.length, name.length - prefix.length - 33)];
  NSString *generation = [name substringFromIndex:name.length - 32];
  BOOL valid = OfflineModelToken(id) &&
    [[name substringWithRange:NSMakeRange(name.length - 33, 1)] isEqualToString:@"_"] &&
    [generation rangeOfString:@"\\A[a-f0-9]{32}\\z" options:NSRegularExpressionSearch].location != NSNotFound;
  return valid ? id : nil;
}

static BOOL OfflineModelDirectoryExists(NSString *path)
{
  if (!path.length) return NO;
  struct stat info;
  return lstat(path.fileSystemRepresentation, &info) == 0 && S_ISDIR(info.st_mode);
}

static NSString *OfflineModelActiveName(NSString *root, NSString *id, BOOL *valid)
{
  *valid = NO;
  if (!root || !OfflineModelToken(id)) return nil;
  NSString *path = [root stringByAppendingPathComponent:[@"active_" stringByAppendingString:id]];
  struct stat info;
  if (lstat(path.fileSystemRepresentation, &info) != 0) {
    *valid = (errno == ENOENT);
    return nil;
  }
  if (!S_ISREG(info.st_mode) || info.st_size <= 0 || info.st_size >= 170) return nil;
  NSString *name = [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:nil];
  *valid = [id isEqualToString:OfflineModelOwner(name, @"model_")];
  return *valid ? name : nil;
}

@interface GStudyMedia : NativeGStudyMediaSpecBase <NativeGStudyMediaSpec, RCTInvalidating, AVAudioPlayerDelegate, AVAudioRecorderDelegate, UIDocumentPickerDelegate>
@end

@implementation GStudyMedia {
  dispatch_queue_t _files;
  AVAudioPlayer *_player;
  NSString *_owner;
  BOOL _activated;
  BOOL _ended;
  UIBackgroundTaskIdentifier _backgroundTask;
  AVQueuePlayer *_queuePlayer;
  NSString *_queueSession;
  NSMutableArray<NSDictionary *> *_queueItems;
  NSMutableArray<NSNumber *> *_queuePrefixSums;
  NSMapTable<AVPlayerItem *, NSNumber *> *_queueItemIndex;
  NSInteger _queueNextEnqueueIndex;
  NSInteger _queueIndex;
  long long _queueTotalDurationMs;
  double _queueSpeed;
  BOOL _queueRepeatAll;
  BOOL _queueCompleteArticle;
  BOOL _queuePausedByUser;
  BOOL _queueActivated;
  BOOL _queueRemoteRegistered;
  BOOL _queueEnded;
  BOOL _queueRepeatWaiting;
  NSString *_queueState;
  NSString *_queueErrorCode;
  NSInteger _queueSequence;
  NSInteger _queueRepeatToken;
  MPMediaItemArtwork *_queueArtwork;
  AVAudioRecorder *_recorder;
  NSString *_recordOwner;
  NSString *_recordId;
  BOOL _recordReady;
  RCTPromiseResolveBlock _exportResolve;
  RCTPromiseRejectBlock _exportReject;
  NSURL *_exportTempURL;
  RCTPromiseResolveBlock _pickResolve;
  BOOL _pickVocabulary;
  GStudyBoundedFileTransfer *_dictionaryDownload;
  GStudyBoundedFileTransfer *_modelFileDownload;
  GStudyBoundedFileTransfer *_learningDownload;
  NSString *_learningRequest;
  nw_path_monitor_t _learningNetwork;
  RCTPromiseRejectBlock _pickReject;
}

RCT_EXPORT_MODULE(GStudyMedia)

- (instancetype)init
{
  self = [super init];
  if (self) {
    _backgroundTask = UIBackgroundTaskInvalid;
    _queueSpeed = 1.0;
    _queueItemIndex = [NSMapTable weakToStrongObjectsMapTable];
    _files = dispatch_queue_create("gstudy.reference-audio", DISPATCH_QUEUE_SERIAL);
    [NSNotificationCenter.defaultCenter addObserver:self
                                           selector:@selector(backgrounded:)
                                               name:UIApplicationWillResignActiveNotification object:nil];
    [NSNotificationCenter.defaultCenter addObserver:self
                                           selector:@selector(interrupted:)
                                               name:AVAudioSessionInterruptionNotification object:nil];
    [NSNotificationCenter.defaultCenter addObserver:self
                                           selector:@selector(routeChanged:)
                                               name:AVAudioSessionRouteChangeNotification object:nil];
    [NSNotificationCenter.defaultCenter addObserver:self
                                           selector:@selector(mediaServicesReset:)
                                               name:AVAudioSessionMediaServicesWereResetNotification object:nil];
    [NSNotificationCenter.defaultCenter addObserver:self
                                           selector:@selector(queueItemDidPlayToEnd:)
                                               name:AVPlayerItemDidPlayToEndTimeNotification object:nil];
    [NSNotificationCenter.defaultCenter addObserver:self
                                           selector:@selector(queueItemFailed:)
                                               name:AVPlayerItemFailedToPlayToEndTimeNotification object:nil];
  }
  return self;
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeGStudyMediaSpecJSI>(params);
}

- (void)put:(NSString *)base64 resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    if (base64.length > (AudioMaxBytes / 3) * 4) {
      reject(@"storage", @"Audio file is too large", nil);
      return;
    }
    NSData *data = [[NSData alloc] initWithBase64EncodedString:base64 options:0];
    NSURL *directory = AudioDirectory();
    if (data.length < 44 || data.length > AudioMaxBytes ||
        ![NSFileManager.defaultManager createDirectoryAtURL:directory withIntermediateDirectories:YES
                                                  attributes:nil error:nullptr] ||
        ![directory setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:nullptr]) {
      reject(@"storage", @"Audio file could not be saved", nil);
      return;
    }
    NSString *fileId = NSUUID.UUID.UUIDString.lowercaseString;
    if (![data writeToURL:AudioFile(fileId) options:NSDataWritingAtomic error:nullptr]) {
      reject(@"storage", @"Audio file could not be saved", nil);
      return;
    }
    resolve(AudioJSON(@{@"fileId" : fileId, @"checksum" : AudioChecksum(data)}));
  });
}

// Serialized with media I/O; fixed roots never include offline model/dictionary packs.
- (void)clearUserMedia:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [self cancelCapture];
    [self releasePlayer];
    [self releaseQueuePlayer];
    if (![GStudyWidgetBridge.shared clearUserData]) {
      reject(@"storage", @"Widget cleanup is incomplete", nil);
      return;
    }
    dispatch_async(self->_files, ^{
      NSFileManager *fm = NSFileManager.defaultManager;
      for (NSURL *url in @[AudioDirectory(), RecordingDirectory()]) {
        NSError *error = nil;
        if ([fm fileExistsAtPath:url.path] && ![fm removeItemAtURL:url error:&error]) {
          reject(@"storage", @"User media cleanup is incomplete", error);
          return;
        }
      }
      // Internal export staging is private; copies saved by the user outside the app are untouched.
      NSURL *temp = [NSURL fileURLWithPath:NSTemporaryDirectory() isDirectory:YES];
      NSError *error = nil;
      NSArray<NSURL *> *files = [fm contentsOfDirectoryAtURL:temp includingPropertiesForKeys:nil options:0 error:&error];
      if (!files) { reject(@"storage", @"Temporary file cleanup is incomplete", error); return; }
      for (NSURL *url in files) {
        if ([url.lastPathComponent hasPrefix:@"gstudy-backup-"] && [url.pathExtension isEqualToString:@"zip"] &&
            ![fm removeItemAtURL:url error:&error]) {
          reject(@"storage", @"Temporary file cleanup is incomplete", error); return;
        }
      }
      resolve(nil);
    });
  });
}

- (void)matches:(NSString *)fileId length:(double)length checksum:(NSString *)checksum
        resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSURL *url = AudioFile(fileId);
    if (!url) {
      reject(@"storage", @"Invalid audio file identifier", nil);
      return;
    }
    id size = nil;
    if (length < 44 || length > AudioMaxBytes ||
        ![url getResourceValue:&size forKey:NSURLFileSizeKey error:nullptr] ||
        ![size isKindOfClass:NSNumber.class] || [size doubleValue] != length) {
      resolve(@NO);
      return;
    }
    NSData *data = [NSData dataWithContentsOfURL:url options:NSDataReadingMappedIfSafe error:nullptr];
    resolve(@(data.length == length && [AudioChecksum(data) isEqualToString:checksum]));
  });
}

- (void)remove:(NSString *)fileId resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSURL *url = AudioFile(fileId);
    if (url && (![NSFileManager.defaultManager fileExistsAtPath:url.path] ||
        [NSFileManager.defaultManager removeItemAtURL:url error:nullptr])) {
      resolve(nil);
    } else {
      reject(@"storage", @"Audio file could not be removed", nil);
    }
  });
}

- (void)load:(NSString *)session fileId:(NSString *)fileId
     resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self loadFile:session fileId:fileId recording:NO resolve:resolve reject:reject];
}

- (void)loadRecording:(NSString *)session fileId:(NSString *)fileId
              resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [self loadFile:session fileId:fileId recording:YES resolve:resolve reject:reject];
}

- (void)loadFile:(NSString *)session fileId:(NSString *)fileId recording:(BOOL)recording
         resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    BOOL allowBackgroundMaterial = !recording && [session hasPrefix:BackgroundMaterialSessionPrefix];
    if (self->_recordOwner ||
        (!allowBackgroundMaterial &&
         UIApplication.sharedApplication.applicationState != UIApplicationStateActive)) {
      reject(@"cancelled", @"Audio session is no longer active", nil);
      return;
    }
    // Only one media owner may run at once.
    [self releaseQueuePlayer];
    // Keep the active audio session and background task alive when advancing to the next queued clip.
    if (allowBackgroundMaterial && [self->_owner hasPrefix:BackgroundMaterialSessionPrefix]) {
      [self stopPlayerOnly];
    } else {
      [self releasePlayer];
    }
    NSURL *file = recording ? RecordingFile(fileId, NO) : AudioFile(fileId);
    if (!file || ![NSFileManager.defaultManager fileExistsAtPath:file.path]) {
      [self releasePlayer];
      reject(@"missing", @"Audio file is missing", nil);
      return;
    }
    AVAudioPlayer *player = [[AVAudioPlayer alloc] initWithContentsOfURL:file error:nullptr];
    player.enableRate = YES;
    player.delegate = self;
    if (!player || player.duration <= 0 || ![player prepareToPlay]) {
      [self releasePlayer];
      reject(@"unavailable", @"Audio could not be prepared", nil);
      return;
    }
    self->_player = player;
    self->_owner = [session copy];
    resolve([self snapshot]);
  });
}

- (void)control:(NSString *)session action:(NSString *)action value:(double)value
        resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    AVAudioPlayer *player = self->_player;
    BOOL allowBackgroundMaterial = [session hasPrefix:BackgroundMaterialSessionPrefix];
    if (!player || ![self->_owner isEqualToString:session] ||
        (!allowBackgroundMaterial &&
         UIApplication.sharedApplication.applicationState != UIApplicationStateActive)) {
      reject(@"cancelled", @"Audio session is no longer active", nil);
      return;
    }
    if (!std::isfinite(value)) {
      reject(@"unavailable", @"Invalid audio action", nil);
      return;
    }
    if ([action isEqualToString:@"play"]) {
      if (!self->_activated) {
        AVAudioSession *audioSession = AVAudioSession.sharedInstance;
        if (![audioSession setCategory:AVAudioSessionCategoryPlayback mode:AVAudioSessionModeSpokenAudio
                               options:0 error:nullptr] || ![audioSession setActive:YES error:nullptr]) {
          reject(@"unavailable", @"Audio playback is unavailable", nil);
          return;
        }
        self->_activated = YES;
      }
      if (self->_ended) player.currentTime = 0;
      self->_ended = NO;
      if (![player play]) {
        [self deactivate];
        [self endBackgroundTransitionTask];
        reject(@"unavailable", @"Audio playback is unavailable", nil);
        return;
      }
      [self endBackgroundTransitionTask];
    } else if ([action isEqualToString:@"pause"]) {
      [player pause];
      [self deactivate];
      [self endBackgroundTransitionTask];
    } else if ([action isEqualToString:@"seek"]) {
      player.currentTime = MIN(MAX(0, value / 1000), player.duration);
      self->_ended = player.currentTime >= player.duration;
    } else if ([action isEqualToString:@"speed"] && value >= 0.749 && value <= 1.501) {
      double snapped = std::round(value * 20.0) / 20.0;
      player.rate = (float)snapped;
    } else if ([action isEqualToString:@"loop"]) {
      player.numberOfLoops = value == 1 ? -1 : 0;
    } else if (![action isEqualToString:@"snapshot"]) {
      reject(@"unavailable", @"Invalid audio action", nil);
      return;
    }
    resolve([self snapshot]);
  });
}

- (void)stop:(NSString *)session resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if ([self->_owner isEqualToString:session]) [self releasePlayer];
    resolve(nil);
  });
}

- (NSString *)snapshot
{
  double roundedRate = std::round((double)_player.rate * 20.0) / 20.0;
  return AudioJSON(@{
    @"durationMs" : @(std::llround(_player.duration * 1000)),
    @"positionMs" : @(std::llround((_ended ? _player.duration : _player.currentTime) * 1000)),
    @"playing" : @(_player.playing), @"speed" : @(roundedRate), @"looping" : @(_player.numberOfLoops < 0)
  });
}

- (void)deactivate
{
  if (!_activated) return;
  _activated = NO;
  [AVAudioSession.sharedInstance setActive:NO
    withOptions:AVAudioSessionSetActiveOptionNotifyOthersOnDeactivation error:nullptr];
}

- (void)beginBackgroundTransitionTask
{
  if (_backgroundTask != UIBackgroundTaskInvalid) return;
  UIApplication *app = UIApplication.sharedApplication;
  if (app.applicationState == UIApplicationStateActive) return;
  __weak GStudyMedia *weakSelf = self;
  _backgroundTask = [app beginBackgroundTaskWithName:@"gstudy.material-audio-transition"
                                   expirationHandler:^{
    dispatch_async(dispatch_get_main_queue(), ^{
      [weakSelf endBackgroundTransitionTask];
    });
  }];
}

- (void)endBackgroundTransitionTask
{
  if (_backgroundTask == UIBackgroundTaskInvalid) return;
  UIBackgroundTaskIdentifier task = _backgroundTask;
  _backgroundTask = UIBackgroundTaskInvalid;
  [UIApplication.sharedApplication endBackgroundTask:task];
}

- (void)stopPlayerOnly
{
  [_player stop];
  _player = nil;
  _owner = nil;
  _ended = NO;
}

- (void)releasePlayer
{
  [self stopPlayerOnly];
  [self deactivate];
  [self endBackgroundTransitionTask];
}

- (void)audioPlayerDidFinishPlaying:(AVAudioPlayer *)player successfully:(BOOL)success
{
  if (player == _player) {
    _ended = YES;
    if ([_owner hasPrefix:BackgroundMaterialSessionPrefix]) {
      // Keep the audio session and a short background task alive until the next clip starts playing.
      [self beginBackgroundTransitionTask];
    } else {
      [self deactivate];
    }
  }
}

- (void)audioPlayerDecodeErrorDidOccur:(AVAudioPlayer *)player error:(NSError *)error
{
  if (player == _player) [self releasePlayer];
}

- (void)microphonePermission:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  AVAudioSessionRecordPermission permission = AVAudioSession.sharedInstance.recordPermission;
  resolve(permission == AVAudioSessionRecordPermissionGranted ? @"granted" :
          permission == AVAudioSessionRecordPermissionUndetermined ? @"notDetermined" : @"denied");
}

- (void)requestMicrophone:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [AVAudioSession.sharedInstance requestRecordPermission:^(BOOL granted) {
      resolve(granted ? @"granted" : @"blocked");
    }];
  });
}

- (void)recordStart:(NSString *)session resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    AVAudioSession *audioSession = AVAudioSession.sharedInstance;
    if (self->_recordOwner || UIApplication.sharedApplication.applicationState == UIApplicationStateBackground) {
      reject(@"cancelled", @"Recording session is unavailable", nil);
      return;
    }
    if (audioSession.recordPermission != AVAudioSessionRecordPermissionGranted) {
      reject(@"blocked", @"Microphone permission is required", nil);
      return;
    }
    [self releaseQueuePlayer];
    [self releasePlayer];
    NSURL *directory = RecordingDirectory();
    if (![NSFileManager.defaultManager createDirectoryAtURL:directory withIntermediateDirectories:YES
                                                  attributes:nil error:nullptr] ||
        ![directory setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:nullptr]) {
      reject(@"storage", @"Recording directory is unavailable", nil);
      return;
    }
    if (![audioSession setCategory:AVAudioSessionCategoryRecord mode:AVAudioSessionModeDefault options:0 error:nullptr] ||
        ![audioSession setActive:YES error:nullptr]) {
      reject(@"unavailable", @"Recording could not start", nil);
      return;
    }
    self->_activated = YES;
    self->_recordId = NSUUID.UUID.UUIDString.lowercaseString;
    self->_recordOwner = [session copy];
    self->_recordReady = NO;
    NSURL *temporary = RecordingFile(self->_recordId, YES);
    AVAudioRecorder *recorder = [[AVAudioRecorder alloc] initWithURL:temporary
       settings:@{
         AVFormatIDKey : @(kAudioFormatMPEG4AAC), AVSampleRateKey : @44100,
         AVNumberOfChannelsKey : @1, AVEncoderBitRateKey : @64000
       } error:nullptr];
    self->_recorder = recorder;
    recorder.delegate = self;
    if (![recorder prepareToRecord] || ![recorder recordForDuration:RecordingLimit]) {
      [self cancelCapture];
      reject(@"unavailable", @"Recording could not start", nil);
      return;
    }
    resolve(nil);
  });
}

- (void)recordState:(NSString *)session resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if (![self->_recordOwner isEqualToString:session]) {
      reject(@"cancelled", @"Recording session is no longer active", nil);
      return;
    }
    const NSTimeInterval elapsed = self->_recordReady ? RecordingLimit : self->_recorder.currentTime;
    resolve(AudioJSON(@{
      @"durationMs" : @(std::llround(MIN(elapsed, RecordingLimit) * 1000)),
      @"finished" : @(self->_recordReady)
    }));
  });
}

- (void)recordFinish:(NSString *)session resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if (![self->_recordOwner isEqualToString:session] ||
        UIApplication.sharedApplication.applicationState == UIApplicationStateBackground) {
      reject(@"cancelled", @"Recording session is no longer active", nil);
      return;
    }
    NSString *fileId = self->_recordId;
    AVAudioRecorder *recorder = self->_recorder;
    self->_recorder = nil;
    self->_recordOwner = nil;
    self->_recordId = nil;
    self->_recordReady = NO;
    [recorder stop];
    [self deactivate];
    NSURL *temporary = RecordingFile(fileId, YES);
    id size = nil;
    BOOL hasSize = [temporary getResourceValue:&size forKey:NSURLFileSizeKey error:nullptr];
    AVAudioPlayer *decoder = hasSize && [size isKindOfClass:NSNumber.class] &&
      [size unsignedIntegerValue] <= RecordingMaxBytes && [size unsignedIntegerValue] > 0
      ? [[AVAudioPlayer alloc] initWithContentsOfURL:temporary error:nullptr] : nil;
    const long long duration = std::llround(decoder.duration * 1000);
    NSData *data = duration > 0 && duration <= RecordingLimit * 1000 + 250
      ? [NSData dataWithContentsOfURL:temporary options:NSDataReadingMappedIfSafe error:nullptr] : nil;
    if (data.length == 0 || data.length > RecordingMaxBytes ||
        ![NSFileManager.defaultManager moveItemAtURL:temporary toURL:RecordingFile(fileId, NO) error:nullptr]) {
      [NSFileManager.defaultManager removeItemAtURL:temporary error:nullptr];
      reject(@"invalidRecording", @"Recording is empty or could not be saved", nil);
      return;
    }
    resolve(AudioJSON(@{@"fileId":fileId, @"byteLength":@(data.length),
                        @"durationMs":@(duration), @"checksum":AudioChecksum(data)}));
  });
}

- (void)recordCancel:(NSString *)session resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if ([self->_recordOwner isEqualToString:session]) [self cancelCapture];
    resolve(nil);
  });
}

- (void)cancelCapture
{
  if (!_recordOwner) return;
  NSURL *temporary = RecordingFile(_recordId, YES);
  AVAudioRecorder *recorder = _recorder;
  _recorder = nil;
  _recordOwner = nil;
  _recordId = nil;
  _recordReady = NO;
  [recorder stop];
  [self deactivate];
  if (temporary) [NSFileManager.defaultManager removeItemAtURL:temporary error:nullptr];
}

- (void)audioRecorderDidFinishRecording:(AVAudioRecorder *)recorder successfully:(BOOL)success
{
  if (_recorder != recorder) return;
  if (success) {
    _recordReady = YES;
    [self deactivate];
  } else {
    [self cancelCapture];
  }
}

- (void)audioRecorderEncodeErrorDidOccur:(AVAudioRecorder *)recorder error:(NSError *)error
{
  if (_recorder == recorder) [self cancelCapture];
}

- (void)recordingMatches:(NSString *)fileId length:(double)length checksum:(NSString *)checksum
                 resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSURL *url = RecordingFile(fileId, NO);
    if (!url) {
      reject(@"storage", @"Invalid recording file identifier", nil);
      return;
    }
    id size = nil;
    if (length < 1 || length > RecordingMaxBytes ||
        ![url getResourceValue:&size forKey:NSURLFileSizeKey error:nullptr] ||
        ![size isKindOfClass:NSNumber.class] || [size doubleValue] != length) {
      resolve(@NO);
      return;
    }
    NSData *data = [NSData dataWithContentsOfURL:url options:NSDataReadingMappedIfSafe error:nullptr];
    resolve(@(data.length == length && [AudioChecksum(data) isEqualToString:checksum]));
  });
}

- (void)readRecording:(NSString *)fileId length:(double)length checksum:(NSString *)checksum
              resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSURL *url = RecordingFile(fileId, NO);
    if (!url || ![NSFileManager.defaultManager fileExistsAtPath:url.path]) {
      reject(@"missing", @"Recording file is missing", nil);
      return;
    }
    if (!std::isfinite(length) || length < 1 || length > RecordingMaxBytes || floor(length) != length) {
      reject(@"storage", @"Invalid recording size", nil);
      return;
    }
    NSFileHandle *handle = [NSFileHandle fileHandleForReadingFromURL:url error:nil];
    if (!handle) { reject(@"storage", @"Recording unavailable", nil); return; }
    NSError *error = nil;
    NSData *data = [handle readDataUpToLength:RecordingMaxBytes + 1 error:&error];
    [handle closeFile];
    if (error || data.length != (NSUInteger)length || ![AudioChecksum(data) isEqualToString:checksum]) {
      reject(@"storage", @"Recording verification failed", nil);
      return;
    }
    resolve([data base64EncodedStringWithOptions:0]);
  });
}

- (void)removeRecording:(NSString *)fileId resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSURL *url = RecordingFile(fileId, NO);
    if (url && (![NSFileManager.defaultManager fileExistsAtPath:url.path] ||
        [NSFileManager.defaultManager removeItemAtURL:url error:nullptr])) {
      resolve(nil);
    } else {
      reject(@"storage", @"Recording file could not be removed", nil);
    }
  });
}

- (void)readAudio:(NSString *)kind fileId:(NSString *)fileId length:(double)length checksum:(NSString *)checksum
          resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    BOOL isRecording = [kind isEqualToString:@"recording"];
    BOOL isReference = [kind isEqualToString:@"reference"];
    if (!isRecording && !isReference) {
      reject(@"storage", @"Unsupported audio kind", nil);
      return;
    }
    NSUInteger cap = isRecording ? RecordingMaxBytes : AudioMaxBytes;
    NSUInteger minBytes = isRecording ? 1 : 44;
    NSURL *url = isRecording ? RecordingFile(fileId, NO) : AudioFile(fileId);
    if (!url || ![NSFileManager.defaultManager fileExistsAtPath:url.path]) {
      reject(@"missing", @"Audio file is missing", nil);
      return;
    }
    if (!std::isfinite(length) || length < minBytes || length > cap || floor(length) != length) {
      reject(@"storage", @"Invalid audio size", nil);
      return;
    }
    NSFileHandle *handle = [NSFileHandle fileHandleForReadingFromURL:url error:nil];
    if (!handle) {
      reject(@"storage", @"Audio unavailable", nil);
      return;
    }
    NSError *error = nil;
    NSData *data = [handle readDataUpToLength:cap + 1 error:&error];
    [handle closeFile];
    if (error || data.length != (NSUInteger)length || ![AudioChecksum(data) isEqualToString:checksum]) {
      reject(@"storage", @"Audio verification failed", nil);
      return;
    }
    resolve([data base64EncodedStringWithOptions:0]);
  });
}

- (void)writeAudio:(NSString *)kind fileId:(NSString *)fileId base64:(NSString *)base64
           resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    BOOL isRecording = [kind isEqualToString:@"recording"];
    BOOL isReference = [kind isEqualToString:@"reference"];
    if (!isRecording && !isReference) {
      reject(@"storage", @"Unsupported audio kind", nil);
      return;
    }
    NSUInteger cap = isRecording ? RecordingMaxBytes : AudioMaxBytes;
    NSUInteger minBytes = isRecording ? 1 : 44;
    if (base64.length > ((cap + 2) / 3) * 4 + 4) {
      reject(@"storage", @"Audio file is too large", nil);
      return;
    }
    NSData *data = [[NSData alloc] initWithBase64EncodedString:base64 options:0];
    NSURL *directory = isRecording ? RecordingDirectory() : AudioDirectory();
    NSURL *target = isRecording ? RecordingFile(fileId, NO) : AudioFile(fileId);
    if (!target || data.length < minBytes || data.length > cap ||
        ![NSFileManager.defaultManager createDirectoryAtURL:directory withIntermediateDirectories:YES
                                                  attributes:nil error:nullptr] ||
        ![directory setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:nullptr] ||
        ![data writeToURL:target options:NSDataWritingAtomic error:nullptr]) {
      reject(@"storage", @"Audio file could not be written", nil);
      return;
    }
    resolve(nil);
  });
}

- (void)exportBackupFile:(NSString *)filename base64:(NSString *)base64
                 resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  if (filename.length == 0 || filename.length > 128 || [filename containsString:@"/"] ||
      [filename containsString:@"\\"] || ![filename hasSuffix:@".zip"]) {
    reject(@"storage", @"Invalid backup filename", nil);
    return;
  }
  NSData *data = [[NSData alloc] initWithBase64EncodedString:base64 options:0];
  if (data.length == 0 || data.length > BackupMaxBytes) {
    reject(@"storage", @"Invalid backup archive size", nil);
    return;
  }
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self->_exportResolve || self->_pickResolve) {
      reject(@"unavailable", @"Backup picker is busy", nil);
      return;
    }
    UIViewController *presenter = RCTPresentedViewController();
    if (!presenter) {
      reject(@"unavailable", @"Presenter is unavailable", nil);
      return;
    }
    NSURL *tempURL = [NSURL fileURLWithPath:NSTemporaryDirectory() isDirectory:YES];
    NSURL *fileURL = [tempURL URLByAppendingPathComponent:filename];
    if (![data writeToURL:fileURL options:NSDataWritingAtomic error:nullptr]) {
      reject(@"storage", @"Backup temp file could not be written", nil);
      return;
    }
    self->_exportResolve = resolve;
    self->_exportReject = reject;
    self->_exportTempURL = fileURL;
    UIDocumentPickerViewController *picker =
        [[UIDocumentPickerViewController alloc] initForExportingURLs:@[fileURL] asCopy:YES];
    picker.delegate = self;
    [presenter presentViewController:picker animated:YES completion:nil];
  });
}

- (void)pickBackupFile:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self->_exportResolve || self->_pickResolve) {
      reject(@"unavailable", @"Backup picker is busy", nil);
      return;
    }
    UIViewController *presenter = RCTPresentedViewController();
    if (!presenter) {
      reject(@"unavailable", @"Presenter is unavailable", nil);
      return;
    }
    self->_pickResolve = resolve;
    self->_pickReject = reject;
    UIDocumentPickerViewController *picker =
        [[UIDocumentPickerViewController alloc] initForOpeningContentTypes:@[UTTypeZIP] asCopy:YES];
    picker.delegate = self;
    [presenter presentViewController:picker animated:YES completion:nil];
  });
}

- (void)pickVocabularyFile:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self->_exportResolve || self->_pickResolve) { reject(@"unavailable", @"Picker is busy", nil); return; }
    UIViewController *presenter = RCTPresentedViewController();
    if (!presenter) { reject(@"unavailable", @"Presenter is unavailable", nil); return; }
    self->_pickResolve = resolve;
    self->_pickReject = reject;
    self->_pickVocabulary = YES;
    UIDocumentPickerViewController *picker = [[UIDocumentPickerViewController alloc] initForOpeningContentTypes:@[UTTypePlainText, UTTypeCommaSeparatedText, UTTypeJSON, UTTypeTabSeparatedText] asCopy:YES];
    picker.delegate = self;
    [presenter presentViewController:picker animated:YES completion:nil];
  });
}

// Check symlinks at the native file boundary; JS stat follows them on some platforms.
- (void)isManagedDictionaryPath:(NSString *)path resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSString *documents = [NSFileManager.defaultManager URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject.path;
    NSString *root = [documents stringByAppendingPathComponent:@"gstudy-dictionary"];
    NSString *candidate = path.stringByStandardizingPath;
    if (![path isEqualToString:candidate]) { resolve(@NO); return; }
    if (![candidate isEqualToString:root] && ![candidate.stringByDeletingLastPathComponent isEqualToString:root]) { resolve(@NO); return; }
    NSDictionary *rootAttributes = [NSFileManager.defaultManager attributesOfItemAtPath:root error:nil];
    if ([candidate isEqualToString:root]) { resolve(@([rootAttributes[NSFileType] isEqualToString:NSFileTypeDirectory])); return; }
    NSDictionary *fileAttributes = [NSFileManager.defaultManager attributesOfItemAtPath:candidate error:nil];
    BOOL valid = [rootAttributes[NSFileType] isEqualToString:NSFileTypeDirectory] && [fileAttributes[NSFileType] isEqualToString:NSFileTypeRegular];
    resolve(@(valid));
  });
}

// Reuse the bounded file transfer, with a separate ephemeral job and strict Assets origin.
- (void)downloadLearningText:(NSString *)requestId url:(NSString *)url maxBytes:(double)maxBytes resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    NSURL *parsed = [NSURL URLWithString:url];
    NSRegularExpression *token = [NSRegularExpression regularExpressionWithPattern:@"^[a-zA-Z0-9_-]{1,100}$" options:0 error:nil];
    NSRegularExpression *path = [NSRegularExpression regularExpressionWithPattern:@"^/ToiNguyen321/g-study-assets/main/[A-Za-z0-9_./-]+\\.json$" options:0 error:nil];
    BOOL valid = [token numberOfMatchesInString:requestId options:0 range:NSMakeRange(0, requestId.length)] == 1 &&
      DictionaryHTTPSURL(parsed) && [parsed.host isEqualToString:@"raw.githubusercontent.com"] && !parsed.query && !parsed.fragment && ![url containsString:@"%"] &&
      [path numberOfMatchesInString:parsed.path options:0 range:NSMakeRange(0, parsed.path.length)] == 1 &&
      ![parsed.path.pathComponents containsObject:@".."] && ![parsed.path.pathComponents containsObject:@"."] &&
      std::isfinite(maxBytes) && maxBytes > 0 && maxBytes <= 16 * 1024 * 1024 && std::floor(maxBytes) == maxBytes;
    if (!valid) { reject(@"invalid", @"Invalid learning request", nil); return; }
    if (self->_learningRequest) { reject(@"busy", @"Learning transfer busy", nil); return; }
    NSString *temporary = [NSTemporaryDirectory() stringByAppendingPathComponent:[@"gstudy-learning-" stringByAppendingString:NSUUID.UUID.UUIDString]];
    self->_learningRequest = requestId;
    self->_learningDownload = [GStudyBoundedFileTransfer new];
    self->_learningDownload.timeoutSeconds = 15;
    self->_learningDownload.redirectPolicy = ^BOOL(NSURL *candidate) { return NO; };
    [self->_learningDownload start:parsed destination:temporary limit:(NSUInteger)maxBytes resolve:^(id value) {
      NSString *result = [NSString stringWithContentsOfFile:temporary encoding:NSUTF8StringEncoding error:nil];
      [NSFileManager.defaultManager removeItemAtPath:temporary error:nil];
      dispatch_async(dispatch_get_main_queue(), ^{
        BOOL canceled = self->_learningDownload.canceled;
        self->_learningRequest = nil;
        if (result.length && !canceled) resolve(result); else reject(@"unavailable", @"Learning content unavailable", nil);
      });
    } reject:^(NSString *code, NSString *message, NSError *error) {
      [NSFileManager.defaultManager removeItemAtPath:temporary error:nil];
      dispatch_async(dispatch_get_main_queue(), ^{ self->_learningRequest = nil; reject(@"unavailable", @"Learning content unavailable", nil); });
    }];
  });
}
- (void)downloadLearningPack:(NSString *)requestId url:(NSString *)url byteLength:(double)byteLength sha256:(NSString *)sha256 uncompressedByteLength:(double)uncompressedByteLength resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    NSURL *parsed = [NSURL URLWithString:url];
    NSRegularExpression *token = [NSRegularExpression regularExpressionWithPattern:@"^[a-zA-Z0-9_-]{1,100}$" options:0 error:nil];
    NSRegularExpression *path = [NSRegularExpression regularExpressionWithPattern:@"^/ToiNguyen321/g-study-assets/main/learning-content/en-vi/packs/[a-z0-9-]+\\.json\\.gz$" options:0 error:nil];
    NSRegularExpression *hash = [NSRegularExpression regularExpressionWithPattern:@"^[a-f0-9]{64}$" options:0 error:nil];
    BOOL valid = [token numberOfMatchesInString:requestId options:0 range:NSMakeRange(0,requestId.length)] == 1 && DictionaryHTTPSURL(parsed) && [parsed.host isEqualToString:@"raw.githubusercontent.com"] && !parsed.query && !parsed.fragment && ![url containsString:@"%"] && [path numberOfMatchesInString:parsed.path options:0 range:NSMakeRange(0,parsed.path.length)] == 1 && [hash numberOfMatchesInString:sha256 options:0 range:NSMakeRange(0,sha256.length)] == 1 && std::isfinite(byteLength) && byteLength > 0 && byteLength <= 32 * 1024 * 1024 && std::floor(byteLength) == byteLength && std::isfinite(uncompressedByteLength) && uncompressedByteLength > 0 && uncompressedByteLength <= 128 * 1024 * 1024 && std::floor(uncompressedByteLength) == uncompressedByteLength;
    if (!valid || self->_learningRequest) { reject(@"unavailable", @"Invalid or busy learning pack", nil); return; }
    NSString *cache = [NSFileManager.defaultManager URLsForDirectory:NSCachesDirectory inDomains:NSUserDomainMask].firstObject.path;
    NSString *folder = [cache stringByAppendingPathComponent:[@"gstudy-learning-pack-" stringByAppendingString:requestId]];
    if ([NSFileManager.defaultManager fileExistsAtPath:folder] || ![NSFileManager.defaultManager createDirectoryAtPath:folder withIntermediateDirectories:NO attributes:@{NSFilePosixPermissions:@0700} error:nil]) { reject(@"storage", @"Pack staging unavailable", nil); return; }
    NSString *compressed = [folder stringByAppendingPathComponent:@"pack.gz"];
    NSString *envelope = [folder stringByAppendingPathComponent:@"envelope.json"];
    self->_learningRequest = requestId;
    self->_learningDownload = [GStudyBoundedFileTransfer new];
    GStudyBoundedFileTransfer *transfer = self->_learningDownload;
    transfer.timeoutSeconds = 180;
    transfer.redirectPolicy = ^BOOL(NSURL *candidate) { return NO; };
    [transfer start:parsed destination:compressed limit:(NSUInteger)byteLength resolve:^(id value) {
      dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY,0), ^{
        NSInputStream *stream = [NSInputStream inputStreamWithFileAtPath:compressed];
        [stream open];
        CC_SHA256_CTX context; CC_SHA256_Init(&context);
        uint8_t buffer[16384]; NSUInteger count = 0; NSInteger received = 0;
        while (!transfer.canceled && (received = [stream read:buffer maxLength:sizeof(buffer)]) > 0) { CC_SHA256_Update(&context,buffer,(CC_LONG)received); count += received; }
        [stream close];
        unsigned char bytes[CC_SHA256_DIGEST_LENGTH]; CC_SHA256_Final(bytes,&context);
        NSMutableString *digest = [NSMutableString stringWithCapacity:64];
        for (NSUInteger i=0;i<CC_SHA256_DIGEST_LENGTH;i++) [digest appendFormat:@"%02x",bytes[i]];
        BOOL complete = !transfer.canceled && received == 0 && count == (NSUInteger)byteLength && [digest isEqualToString:sha256];
        if (complete) complete = ExtractDictionaryGzip(compressed,envelope,(NSUInteger)uncompressedByteLength,^BOOL { return transfer.canceled; });
        unsigned long long size = [[NSFileManager.defaultManager attributesOfItemAtPath:envelope error:nil] fileSize];
        complete = complete && size == (unsigned long long)uncompressedByteLength && !transfer.canceled;
        [NSFileManager.defaultManager removeItemAtPath:compressed error:nil];
        if (!complete) [NSFileManager.defaultManager removeItemAtPath:folder error:nil];
        dispatch_async(dispatch_get_main_queue(), ^{ self->_learningRequest = nil; if (complete) resolve(envelope); else reject(@"unavailable", @"Learning pack verification failed", nil); });
      });
    } reject:^(NSString *code, NSString *message, NSError *error) {
      [NSFileManager.defaultManager removeItemAtPath:folder error:nil];
      dispatch_async(dispatch_get_main_queue(), ^{ self->_learningRequest = nil; reject(@"unavailable", @"Learning pack download failed", nil); });
    }];
  });
}

- (void)learningTransferBytes:(NSString *)requestId resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{ resolve(@([self->_learningRequest isEqualToString:requestId] ? self->_learningDownload.transferredBytes : 0)); });
}
- (void)cancelLearningTransfer:(NSString *)requestId resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{ if ([self->_learningRequest isEqualToString:requestId]) [self->_learningDownload cancel]; resolve(nil); });
}
- (void)observeLearningConnectivity:(BOOL)enabled resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self->_learningNetwork) { nw_path_monitor_cancel(self->_learningNetwork); self->_learningNetwork = nil; }
    if (enabled) {
      self->_learningNetwork = nw_path_monitor_create();
      __weak GStudyMedia *weakSelf = self;
      nw_path_monitor_set_update_handler(self->_learningNetwork, ^(nw_path_t path) {
        [weakSelf emitOnLearningConnectivity:@{@"online": @(nw_path_get_status(path) == nw_path_status_satisfied)}];
      });
      nw_path_monitor_set_queue(self->_learningNetwork, dispatch_get_main_queue());
      nw_path_monitor_start(self->_learningNetwork);
    }
    resolve(nil);
  });
}

- (void)downloadDictionary:(NSString *)url destination:(NSString *)destination maxBytes:(double)maxBytes resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    NSURL *parsed = [NSURL URLWithString:url];
    NSString *documents = [NSFileManager.defaultManager URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject.path.stringByResolvingSymlinksInPath;
    NSString *expected = [[documents stringByAppendingPathComponent:@"gstudy-dictionary/download-stage.sqlite"] stringByStandardizingPath];
    NSString *target = destination.stringByResolvingSymlinksInPath.stringByStandardizingPath;
    NSDictionary *rootAttributes = [NSFileManager.defaultManager attributesOfItemAtPath:expected.stringByDeletingLastPathComponent error:nil];
    if (![rootAttributes[NSFileType] isEqualToString:NSFileTypeDirectory]) { reject(@"invalid", @"Invalid dictionary directory", nil); return; }
    if (!DictionaryReleaseURL(parsed) || ![expected isEqualToString:target] || maxBytes <= 0 || maxBytes > 20 * 1024 * 1024 || !std::isfinite(maxBytes) || std::floor(maxBytes) != maxBytes) { reject(@"invalid", @"Invalid dictionary download", nil); return; }
    if (self->_dictionaryDownload.running) { reject(@"unavailable", @"Download is busy", nil); return; }
    self->_dictionaryDownload = [GStudyBoundedFileTransfer new];
    [self->_dictionaryDownload start:parsed destination:target limit:(NSUInteger)maxBytes resolve:resolve reject:reject];
  });
}

- (void)extractDictionaryGzip:(NSString *)source destination:(NSString *)destination maxBytes:(double)maxBytes resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    NSString *documents = [NSFileManager.defaultManager URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject.path;
    NSString *root = [documents stringByAppendingPathComponent:@"gstudy-dictionary"];
    NSString *input = [root stringByAppendingPathComponent:@"download-stage.sqlite"];
    NSString *output = [root stringByAppendingPathComponent:@"extract-stage.sqlite"];
    NSDictionary *folder = [NSFileManager.defaultManager attributesOfItemAtPath:root error:nil];
    NSDictionary *file = [NSFileManager.defaultManager attributesOfItemAtPath:source error:nil];
    BOOL paths = [source.stringByResolvingSymlinksInPath isEqualToString:input.stringByResolvingSymlinksInPath] && [destination.stringByResolvingSymlinksInPath isEqualToString:output.stringByResolvingSymlinksInPath];
    if (!paths || ![folder[NSFileType] isEqualToString:NSFileTypeDirectory] || ![file[NSFileType] isEqualToString:NSFileTypeRegular] || [NSFileManager.defaultManager fileExistsAtPath:destination] || !std::isfinite(maxBytes) || maxBytes <= 0 || maxBytes > 50 * 1024 * 1024 || std::floor(maxBytes) != maxBytes) { reject(@"invalid", @"Invalid dictionary extraction", nil); return; }
    if (self->_dictionaryDownload.running) { reject(@"unavailable", @"Dictionary transfer is busy", nil); return; }
    self->_dictionaryDownload = [GStudyBoundedFileTransfer new];
    [self->_dictionaryDownload extract:source destination:destination limit:(NSUInteger)maxBytes resolve:resolve reject:reject];
  });
}

- (void)cancelDictionaryDownload:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{ [self->_dictionaryDownload cancel]; resolve(nil); });
}

- (void)offlineModelRoot:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSString *root = OfflineModelRoot();
    if (root) resolve(root);
    else reject(@"storage", @"Offline model storage unavailable", nil);
  });
}

- (void)createOfflineModelStage:(NSString *)id resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSString *root = OfflineModelRoot();
    if (!root || !OfflineModelToken(id)) { reject(@"invalid", @"Invalid offline model owner", nil); return; }
    NSString *nonce = [NSUUID.UUID.UUIDString.lowercaseString stringByReplacingOccurrencesOfString:@"-" withString:@""];
    NSString *name = [NSString stringWithFormat:@"stage_%@_%@", id, nonce];
    if (mkdir([[root stringByAppendingPathComponent:name] fileSystemRepresentation], 0700) != 0) {
      reject(@"storage", @"Offline model stage unavailable", nil);
      return;
    }
    resolve(name);
  });
}

- (void)removeOfflineModelDirectory:(NSString *)name resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSString *root = OfflineModelRoot();
    NSString *stageOwner = OfflineModelOwner(name, @"stage_");
    NSString *modelOwner = OfflineModelOwner(name, @"model_");
    BOOL valid = YES;
    NSString *active = modelOwner ? OfflineModelActiveName(root, modelOwner, &valid) : nil;
    if (!root || (!stageOwner && !modelOwner) || !valid || [active isEqualToString:name]) {
      reject(@"invalid", @"Offline model directory cannot be removed", nil);
      return;
    }
    NSString *path = [root stringByAppendingPathComponent:name];
    struct stat info;
    if (lstat(path.fileSystemRepresentation, &info) != 0 && errno == ENOENT) { resolve(nil); return; }
    if (!OfflineModelDirectoryExists(path) ||
        ![NSFileManager.defaultManager removeItemAtPath:path error:nil]) {
      reject(@"storage", @"Offline model cleanup failed", nil);
      return;
    }
    resolve(nil);
  });
}

- (void)downloadOfflineModelFile:(NSString *)url
                           stage:(NSString *)stage
                            file:(NSString *)file
                           hosts:(NSArray *)hosts
                        maxBytes:(double)maxBytes
                        wifiOnly:(BOOL)wifiOnly
                         resolve:(RCTPromiseResolveBlock)resolve
                          reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    NSURL *parsed = [NSURL URLWithString:url];
    NSSet *allowed = [NSSet setWithArray:hosts];
    BOOL (^checkURL)(NSURL *) = ^BOOL(NSURL *candidate) {
      return DictionaryHTTPSURL(candidate) && [allowed containsObject:candidate.host.lowercaseString];
    };
    if (!checkURL(parsed) || parsed.query || !OfflineModelOwner(stage, @"stage_") ||
        !OfflineModelToken(file) || allowed.count == 0 || allowed.count > 16 ||
        !std::isfinite(maxBytes) || maxBytes <= 0 || maxBytes > 2.0 * 1024 * 1024 * 1024 ||
        std::floor(maxBytes) != maxBytes) {
      reject(@"invalid", @"Invalid offline model request", nil);
      return;
    }
    if (self->_modelFileDownload.running) {
      reject(@"unavailable", @"Offline model download is busy", nil);
      return;
    }
    NSString *folder = [OfflineModelRoot() stringByAppendingPathComponent:stage];
    NSString *target = [folder stringByAppendingPathComponent:file];
    struct stat info;
    if (!OfflineModelDirectoryExists(folder) ||
        lstat(target.fileSystemRepresentation, &info) == 0) {
      reject(@"storage", @"Offline model staging unavailable", nil);
      return;
    }
    self->_modelFileDownload = [GStudyBoundedFileTransfer new];
    self->_modelFileDownload.redirectPolicy = checkURL;
    self->_modelFileDownload.wifiOnly = wifiOnly;
    self->_modelFileDownload.exactLength = YES;
    [self->_modelFileDownload start:parsed destination:target limit:(NSUInteger)maxBytes resolve:resolve reject:reject];
  });
}

// Same bounded, cancellable native writer as app-managed model packs. Only voice staging is writable.
- (void)downloadVoiceModelFile:(NSString *)url destination:(NSString *)destination maxBytes:(double)maxBytes resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    NSString *root = [[[NSFileManager.defaultManager URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject.path stringByAppendingPathComponent:@"KittenTTS"] stringByResolvingSymlinksInPath];
    NSString *prefix = [root stringByAppendingString:@"/"];
    NSString *resolved = destination.stringByResolvingSymlinksInPath;
    NSString *relative = [resolved hasPrefix:prefix] ? [resolved substringFromIndex:prefix.length] : @"";
    NSString *pattern = @"^(NanoInt8|Nano|Micro|Mini)-staging/(kitten-tts-(nano|micro|mini)-0[.]8(-int8)?/(kitten_tts_(nano|micro|mini)_v0_8[.]onnx|voices[.]npz)|CEPhonemizer/(en_rules|en_list))$";
    BOOL validPath = [[NSPredicate predicateWithFormat:@"SELF MATCHES %@", pattern] evaluateWithObject:relative] && [resolved isEqualToString:[root stringByAppendingPathComponent:relative]];
    NSSet *hosts = [NSSet setWithArray:@[@"huggingface.co", @"us.aws.cdn.hf.co", @"cdn-lfs.huggingface.co", @"cdn-lfs-us-1.hf.co", @"cdn-lfs-eu-1.hf.co", @"cas-bridge.xethub.hf.co", @"raw.githubusercontent.com"]];
    BOOL (^checkURL)(NSURL *) = ^BOOL(NSURL *candidate) { return DictionaryHTTPSURL(candidate) && [hosts containsObject:candidate.host.lowercaseString]; };
    NSURL *parsed = [NSURL URLWithString:url];
    if (!validPath || !checkURL(parsed) || parsed.query || !std::isfinite(maxBytes) || maxBytes <= 0 || maxBytes > 200 * 1024 * 1024 || std::floor(maxBytes) != maxBytes || [NSFileManager.defaultManager fileExistsAtPath:destination]) {
      reject(@"invalid", @"Invalid voice model staging request", nil); return;
    }
    if (self->_modelFileDownload.running) { reject(@"unavailable", @"Model transfer is busy", nil); return; }
    self->_modelFileDownload = [GStudyBoundedFileTransfer new];
    self->_modelFileDownload.redirectPolicy = checkURL;
    self->_modelFileDownload.timeoutSeconds = 300;
    self->_modelFileDownload.idleTimeoutSeconds = 15;
    [self->_modelFileDownload start:parsed destination:destination limit:(NSUInteger)maxBytes resolve:resolve reject:^(NSString *code, NSString *message, NSError *error) {
      reject(error.code == NSURLErrorTimedOut ? @"timeout" : code, @"Voice model transfer failed", error);
    }];
  });
}

- (void)getLearningConnectivity:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    __block nw_path_monitor_t monitor = nw_path_monitor_create();
    __block BOOL finished = NO;
    nw_path_monitor_set_queue(monitor, dispatch_get_main_queue());
    nw_path_monitor_set_update_handler(monitor, ^(nw_path_t path) {
      if (finished) return;
      finished = YES; resolve(@(nw_path_get_status(path) == nw_path_status_satisfied));
      nw_path_monitor_cancel(monitor); monitor = nil;
    });
    nw_path_monitor_start(monitor);
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 2 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
      if (!finished) { finished = YES; nw_path_monitor_cancel(monitor); monitor = nil; resolve(@NO); }
    });
  });
}

- (void)cancelOfflineModelDownload:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{ [self->_modelFileDownload cancel]; resolve(nil); });
}

- (void)promoteOfflineModelDirectory:(NSString *)stage
                           generation:(NSString *)generation
                              resolve:(RCTPromiseResolveBlock)resolve
                               reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSString *owner = OfflineModelOwner(stage, @"stage_");
    NSString *root = OfflineModelRoot();
    if (!root || !owner || ![owner isEqualToString:OfflineModelOwner(generation, @"model_")] ||
        ![[stage substringFromIndex:6] isEqualToString:[generation substringFromIndex:6]]) {
      reject(@"invalid", @"Invalid model generation", nil);
      return;
    }
    NSString *source = [root stringByAppendingPathComponent:stage];
    NSString *target = [root stringByAppendingPathComponent:generation];
    struct stat info;
    if (!OfflineModelDirectoryExists(source) || lstat(target.fileSystemRepresentation, &info) == 0 ||
        rename(source.fileSystemRepresentation, target.fileSystemRepresentation) != 0) {
      reject(@"storage", @"Offline model promotion failed", nil);
      return;
    }
    resolve(nil);
  });
}

- (void)readOfflineModelGeneration:(NSString *)id
                            resolve:(RCTPromiseResolveBlock)resolve
                             reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    BOOL valid;
    NSString *name = OfflineModelActiveName(OfflineModelRoot(), id, &valid);
    if (valid) resolve(name ?: NSNull.null);
    else reject(@"invalid", @"Invalid model registry entry", nil);
  });
}

- (void)commitOfflineModelGeneration:(NSString *)id
                            generation:(NSString *)generation
                               resolve:(RCTPromiseResolveBlock)resolve
                                reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSString *root = OfflineModelRoot();
    if (!root || ![id isEqualToString:OfflineModelOwner(generation, @"model_")] ||
        !OfflineModelDirectoryExists([root stringByAppendingPathComponent:generation])) {
      reject(@"invalid", @"Invalid offline model generation", nil);
      return;
    }
    NSString *path = [root stringByAppendingPathComponent:[@"active_" stringByAppendingString:id]];
    NSData *data = [generation dataUsingEncoding:NSUTF8StringEncoding];
    if (![data writeToFile:path options:NSDataWritingAtomic error:nil]) {
      reject(@"storage", @"Offline model registry commit failed", nil);
      return;
    }
    resolve(nil);
  });
}

- (void)clearOfflineModelGeneration:(NSString *)id
                           generation:(NSString *)generation
                              resolve:(RCTPromiseResolveBlock)resolve
                               reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(_files, ^{
    NSString *root = OfflineModelRoot();
    BOOL valid;
    NSString *active = OfflineModelActiveName(root, id, &valid);
    if (!valid || ![active isEqualToString:generation]) {
      reject(@"invalid", @"Offline model generation changed", nil);
      return;
    }
    NSString *path = [root stringByAppendingPathComponent:[@"active_" stringByAppendingString:id]];
    if (unlink(path.fileSystemRepresentation) != 0) {
      reject(@"storage", @"Offline model registry update failed", nil);
      return;
    }
    resolve(nil);
  });
}

- (void)cleanupExportTemp
{
  if (_exportTempURL) {
    [NSFileManager.defaultManager removeItemAtURL:_exportTempURL error:nullptr];
    _exportTempURL = nil;
  }
}

- (void)documentPicker:(UIDocumentPickerViewController *)controller didPickDocumentsAtURLs:(NSArray<NSURL *> *)urls
{
  if (_exportResolve) {
    RCTPromiseResolveBlock resolve = _exportResolve;
    _exportResolve = nil;
    _exportReject = nil;
    [self cleanupExportTemp];
    resolve(@YES);
    return;
  }
  if (_pickResolve) {
    RCTPromiseResolveBlock resolve = _pickResolve;
    RCTPromiseRejectBlock reject = _pickReject;
    _pickResolve = nil;
    _pickReject = nil;
    BOOL vocabulary = _pickVocabulary;
    _pickVocabulary = NO;
    NSURL *url = urls.firstObject;
    if (!url) {
      resolve(NSNull.null);
      return;
    }
    if (vocabulary && ![@[@"txt", @"csv", @"tsv", @"json"] containsObject:url.pathExtension.lowercaseString]) {
      reject(@"invalid", @"Unsupported file type", nil);
      return;
    }
    dispatch_async(_files, ^{
      BOOL scoped = [url startAccessingSecurityScopedResource];
      NSFileHandle *handle = [NSFileHandle fileHandleForReadingFromURL:url error:nil];
      NSError *error = nil;
      NSUInteger limit = vocabulary ? 2 * 1024 * 1024 : BackupMaxBytes;
      NSData *data = handle ? [handle readDataUpToLength:limit + 1 error:&error] : nil;
      [handle closeFile];
      if (scoped) [url stopAccessingSecurityScopedResource];
      NSString *text = vocabulary && data ? [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] : nil;
      if (!handle || error || data.length == 0 || data.length > limit || (vocabulary && !text)) {
        reject(@"storage", @"Backup archive could not be read", nil);
      } else {
        resolve(vocabulary ? text : [data base64EncodedStringWithOptions:0]);
      }
    });
  }
}

- (void)documentPickerWasCancelled:(UIDocumentPickerViewController *)controller
{
  if (_exportResolve) {
    RCTPromiseResolveBlock resolve = _exportResolve;
    _exportResolve = nil;
    _exportReject = nil;
    [self cleanupExportTemp];
    resolve(@NO);
    return;
  }
  if (_pickResolve) {
    RCTPromiseResolveBlock resolve = _pickResolve;
    _pickResolve = nil;
    _pickReject = nil;
    _pickVocabulary = NO;
    resolve(NSNull.null);
  }
}

- (void)queueCapabilities:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve(AudioJSON(@{@"backgroundQueue" : @YES, @"nowPlaying" : @YES}));
}

- (double)snapRate:(double)value
{
  return std::round(value * 20.0) / 20.0;
}

- (BOOL)activateQueueAudioSession
{
  if (_queueActivated) return YES;
  AVAudioSession *audioSession = AVAudioSession.sharedInstance;
  if (![audioSession setCategory:AVAudioSessionCategoryPlayback mode:AVAudioSessionModeSpokenAudio
                         options:0 error:nullptr] || ![audioSession setActive:YES error:nullptr]) {
    return NO;
  }
  _queueActivated = YES;
  return YES;
}

- (void)deactivateQueueAudioSession
{
  if (!_queueActivated) return;
  _queueActivated = NO;
  [AVAudioSession.sharedInstance setActive:NO
    withOptions:AVAudioSessionSetActiveOptionNotifyOthersOnDeactivation error:nullptr];
}

- (MPMediaItemArtwork *)queueAppArtwork
{
  if (_queueArtwork) return _queueArtwork;
  UIImage *icon = [UIImage imageNamed:@"AppIcon"];
  if (!icon) {
    NSArray *iconFiles = [NSBundle.mainBundle objectForInfoDictionaryKey:@"CFBundleIcons"][@"CFBundlePrimaryIcon"][@"CFBundleIconFiles"];
    NSString *name = iconFiles.lastObject;
    if (name.length > 0) icon = [UIImage imageNamed:name];
  }
  if (!icon) return nil;
  _queueArtwork = [[MPMediaItemArtwork alloc] initWithBoundsSize:icon.size requestHandler:^UIImage * _Nonnull(CGSize size) {
    return icon;
  }];
  return _queueArtwork;
}

- (NSInteger)activeQueueIndex
{
  AVPlayerItem *current = _queuePlayer.currentItem;
  if (current) {
    NSNumber *mapped = [_queueItemIndex objectForKey:current];
    if (mapped) return mapped.integerValue;
  }
  return _queueIndex;
}

- (long long)currentQueueItemPositionMs:(NSInteger)index
{
  if (index < 0 || index >= (NSInteger)_queueItems.count) return 0;
  long long itemDurationMs = [_queueItems[index][@"durationMs"] longLongValue];
  if (_queueEnded || _queueRepeatWaiting) return itemDurationMs;
  AVPlayerItem *current = _queuePlayer.currentItem;
  if (!current) return 0;
  CMTime time = current.currentTime;
  if (!CMTIME_IS_NUMERIC(time)) return 0;
  long long pos = std::llround(CMTimeGetSeconds(time) * 1000.0);
  if (pos < 0) pos = 0;
  if (pos > itemDurationMs) pos = itemDurationMs;
  return pos;
}

- (long long)currentQueueTimelineMs
{
  NSInteger index = [self activeQueueIndex];
  if (index < 0 || index >= (NSInteger)_queuePrefixSums.count) return 0;
  long long prefix = [_queuePrefixSums[index] longLongValue];
  return prefix + [self currentQueueItemPositionMs:index];
}

- (void)updateNowPlayingInfoAtPositionMs:(long long)timelineMs rate:(double)rate
{
  if (!_queueSession || _queueItems.count == 0) return;
  NSInteger idx = MAX(0, MIN((NSInteger)_queueItems.count - 1, [self activeQueueIndex]));
  NSString *label = _queueItems[idx][@"label"] ?: @"";
  NSMutableDictionary *info = [NSMutableDictionary dictionaryWithDictionary:@{
    MPMediaItemPropertyTitle : @"GStudy English",
    MPMediaItemPropertyArtist : label,
    MPMediaItemPropertyPlaybackDuration : @(_queueTotalDurationMs / 1000.0),
    MPNowPlayingInfoPropertyElapsedPlaybackTime : @(MAX(0LL, timelineMs) / 1000.0),
    MPNowPlayingInfoPropertyPlaybackRate : @(rate),
    MPNowPlayingInfoPropertyDefaultPlaybackRate : @(_queueSpeed),
    MPNowPlayingInfoPropertyPlaybackQueueIndex : @(idx),
    MPNowPlayingInfoPropertyPlaybackQueueCount : @(_queueItems.count),
  }];
  MPMediaItemArtwork *artwork = [self queueAppArtwork];
  if (artwork) info[MPMediaItemPropertyArtwork] = artwork;
  MPNowPlayingInfoCenter.defaultCenter.nowPlayingInfo = info;
  BOOL isPlaying = [_queueState isEqualToString:@"playing"] && !_queueRepeatWaiting;
  BOOL isInterrupted = [_queueState isEqualToString:@"interrupted"];
  BOOL isPaused = [_queueState isEqualToString:@"paused"] || _queuePausedByUser;
  BOOL isEnded = _queueEnded || [_queueState isEqualToString:@"completed"] || [_queueState isEqualToString:@"failed"];
  [GStudyWidgetBridge.shared syncLiveActivity:_queueSession
                                    itemIndex:idx
                                   rangeLabel:label
                                        speed:_queueSpeed
                                      playing:isPlaying
                                       paused:isPaused
                                  interrupted:isInterrupted
                                        ended:isEnded];
}

- (void)updateNowPlayingInfo
{
  BOOL playing = [_queueState isEqualToString:@"playing"] && !_queueRepeatWaiting;
  [self updateNowPlayingInfoAtPositionMs:[self currentQueueTimelineMs]
                                    rate:(playing ? _queueSpeed : 0.0)];
}

- (void)updateRemoteCommandStates
{
  MPRemoteCommandCenter *center = MPRemoteCommandCenter.sharedCommandCenter;
  BOOL active = _queueSession != nil && _queueItems.count > 0 && !_queueEnded;
  BOOL canLoop = _queueRepeatAll && _queueCompleteArticle;
  NSInteger idx = [self activeQueueIndex];
  center.playCommand.enabled = active;
  center.pauseCommand.enabled = active;
  center.togglePlayPauseCommand.enabled = active;
  center.stopCommand.enabled = active;
  center.previousTrackCommand.enabled = active && (idx > 0 || canLoop);
  center.nextTrackCommand.enabled = active && (idx + 1 < (NSInteger)_queueItems.count || canLoop);
  center.changePlaybackPositionCommand.enabled = active && _queueTotalDurationMs > 0;
  center.changePlaybackRateCommand.enabled = active;
}

- (void)registerRemoteCommands
{
  if (_queueRemoteRegistered) {
    [self updateRemoteCommandStates];
    return;
  }
  _queueRemoteRegistered = YES;
  MPRemoteCommandCenter *center = MPRemoteCommandCenter.sharedCommandCenter;
  [center.playCommand addTarget:self action:@selector(handleRemotePlay:)];
  [center.pauseCommand addTarget:self action:@selector(handleRemotePause:)];
  [center.togglePlayPauseCommand addTarget:self action:@selector(handleRemoteTogglePlayPause:)];
  [center.nextTrackCommand addTarget:self action:@selector(handleRemoteNext:)];
  [center.previousTrackCommand addTarget:self action:@selector(handleRemotePrev:)];
  [center.stopCommand addTarget:self action:@selector(handleRemoteStop:)];
  [center.changePlaybackPositionCommand addTarget:self action:@selector(handleRemoteSeek:)];
  center.changePlaybackRateCommand.supportedPlaybackRates = @[
    @0.75, @0.8, @0.85, @0.9, @0.95, @1.0, @1.05, @1.1, @1.15, @1.2, @1.25,
    @1.3, @1.35, @1.4, @1.45, @1.5
  ];
  [center.changePlaybackRateCommand addTarget:self action:@selector(handleRemoteChangeRate:)];
  [self updateRemoteCommandStates];
}

- (void)clearNowPlayingAndRemoteCommands
{
  if (_queueRemoteRegistered) {
    _queueRemoteRegistered = NO;
    MPRemoteCommandCenter *center = MPRemoteCommandCenter.sharedCommandCenter;
    [center.playCommand removeTarget:self];
    [center.pauseCommand removeTarget:self];
    [center.togglePlayPauseCommand removeTarget:self];
    [center.nextTrackCommand removeTarget:self];
    [center.previousTrackCommand removeTarget:self];
    [center.stopCommand removeTarget:self];
    [center.changePlaybackPositionCommand removeTarget:self];
    [center.changePlaybackRateCommand removeTarget:self];
    center.playCommand.enabled = NO;
    center.pauseCommand.enabled = NO;
    center.togglePlayPauseCommand.enabled = NO;
    center.nextTrackCommand.enabled = NO;
    center.previousTrackCommand.enabled = NO;
    center.stopCommand.enabled = NO;
    center.changePlaybackPositionCommand.enabled = NO;
    center.changePlaybackRateCommand.enabled = NO;
  }
  MPNowPlayingInfoCenter.defaultCenter.nowPlayingInfo = nil;
  if (_queueSession) {
    [GStudyWidgetBridge.shared endLiveActivity:_queueSession];
  }
}

- (void)refillQueueWindow
{
  if (!_queuePlayer || !_queueItems) return;
  while (_queueNextEnqueueIndex < (NSInteger)_queueItems.count &&
         _queuePlayer.items.count < QueueLookaheadCount) {
    NSURL *url = _queueItems[_queueNextEnqueueIndex][@"url"];
    NSDictionary *entry = _queueItems[_queueNextEnqueueIndex];
    AVPlayerItem *item;
    if (entry[@"startMs"]) {
      // A composition gives each sentence its own zero-based media time without
      // rewriting/resampling WAV bytes or seeking the next queued item on playback.
      AVURLAsset *asset = [AVURLAsset URLAssetWithURL:url options:nil];
      AVMutableComposition *composition = [AVMutableComposition composition];
      CMTime start = CMTimeMake([entry[@"startMs"] longLongValue], 1000);
      CMTime end = CMTimeMinimum(CMTimeMake([entry[@"endMs"] longLongValue], 1000), asset.duration);
      if (![composition insertTimeRange:CMTimeRangeFromTimeToTime(start, end) ofAsset:asset atTime:kCMTimeZero error:nullptr]) {
        _queueState = @"failed"; _queueErrorCode = @"unavailable"; break;
      }
      item = [AVPlayerItem playerItemWithAsset:composition];
    } else item = [AVPlayerItem playerItemWithURL:url];
    item.audioTimePitchAlgorithm = AVAudioTimePitchAlgorithmTimeDomain;
    [_queueItemIndex setObject:@(_queueNextEnqueueIndex) forKey:item];
    [_queuePlayer insertItem:item afterItem:nil];
    _queueNextEnqueueIndex++;
  }
}

- (BOOL)rebuildQueueFromIndex:(NSInteger)targetIndex offsetMs:(long long)offsetMs autoPlay:(BOOL)autoPlay
{
  if (!_queueSession || _queueItems.count == 0) return NO;
  if (targetIndex < 0) targetIndex = 0;
  if (targetIndex >= (NSInteger)_queueItems.count) targetIndex = (NSInteger)_queueItems.count - 1;
  _queueRepeatToken++;
  _queueRepeatWaiting = NO;
  _queueEnded = NO;
  if (!_queuePlayer) {
    _queuePlayer = [[AVQueuePlayer alloc] init];
    _queuePlayer.automaticallyWaitsToMinimizeStalling = NO;
  }
  [_queuePlayer pause];
  [_queuePlayer removeAllItems];
  [_queueItemIndex removeAllObjects];
  _queueIndex = targetIndex;
  _queueNextEnqueueIndex = targetIndex;
  [self refillQueueWindow];
  if (!_queuePlayer.currentItem || [_queueState isEqualToString:@"failed"]) return NO;
  if (offsetMs > 0 && _queuePlayer.currentItem) {
    CMTime seekTime = CMTimeMakeWithSeconds(offsetMs / 1000.0, 1000);
    [_queuePlayer seekToTime:seekTime toleranceBefore:kCMTimeZero toleranceAfter:kCMTimeZero];
  }
  if (autoPlay) {
    if (![self activateQueueAudioSession]) {
      _queueState = @"failed";
      _queueErrorCode = @"unavailable";
      [self clearNowPlayingAndRemoteCommands];
      [self endBackgroundTransitionTask];
      return NO;
    }
    _queuePausedByUser = NO;
    _queueState = @"playing";
    [_queuePlayer playImmediatelyAtRate:(float)_queueSpeed];
    [self endBackgroundTransitionTask];
  } else {
    _queueState = @"paused";
  }
  _queueSequence++;
  [self registerRemoteCommands];
  [self updateNowPlayingInfoAtPositionMs:([_queuePrefixSums[targetIndex] longLongValue] + MAX(0LL, offsetMs))
                                    rate:(autoPlay ? _queueSpeed : 0.0)];
  return YES;
}

- (BOOL)seekQueueTimelineMs:(long long)timelineMs
{
  if (!_queueSession || _queueItems.count == 0) return NO;
  long long clamped = MAX(0LL, MIN(_queueTotalDurationMs, timelineMs));
  NSInteger targetIndex = (NSInteger)_queueItems.count - 1;
  for (NSInteger i = 0; i < (NSInteger)_queueItems.count; i++) {
    long long start = [_queuePrefixSums[i] longLongValue];
    long long dur = [_queueItems[i][@"durationMs"] longLongValue];
    if (clamped < start + dur || i == (NSInteger)_queueItems.count - 1) {
      targetIndex = i;
      break;
    }
  }
  long long offsetMs = MAX(0LL, clamped - [_queuePrefixSums[targetIndex] longLongValue]);
  long long maxOffset = [_queueItems[targetIndex][@"durationMs"] longLongValue];
  if (offsetMs >= maxOffset && maxOffset > 0) offsetMs = maxOffset - 1;
  BOOL shouldPlay = !_queuePausedByUser && ![_queueState isEqualToString:@"paused"] &&
      ![_queueState isEqualToString:@"interrupted"];
  NSInteger currentIdx = [self activeQueueIndex];
  if (targetIndex == currentIdx && _queuePlayer.currentItem && !_queueEnded && !_queueRepeatWaiting) {
    CMTime seekTime = CMTimeMakeWithSeconds(offsetMs / 1000.0, 1000);
    [_queuePlayer seekToTime:seekTime toleranceBefore:kCMTimeZero toleranceAfter:kCMTimeZero];
    _queueSequence++;
    [self updateNowPlayingInfoAtPositionMs:clamped rate:(shouldPlay ? _queueSpeed : 0.0)];
    return YES;
  }
  return [self rebuildQueueFromIndex:targetIndex offsetMs:offsetMs autoPlay:shouldPlay];
}

- (BOOL)applyQueueCommand:(NSString *)action value:(double)value errorCode:(NSString **)errorCode
{
  if (!_queueSession || _queueItems.count == 0) {
    if (errorCode) *errorCode = @"cancelled";
    return NO;
  }
  if ([action isEqualToString:@"snapshot"]) {
    return YES;
  }
  if (!std::isfinite(value)) {
    if (errorCode) *errorCode = @"unavailable";
    return NO;
  }
  if ([action isEqualToString:@"play"]) {
    if (_queueEnded || _queueRepeatWaiting || !_queuePlayer.currentItem) {
      NSInteger startIdx = _queueEnded ? 0 : [self activeQueueIndex];
      return [self rebuildQueueFromIndex:startIdx offsetMs:0 autoPlay:YES];
    }
    if (![self activateQueueAudioSession]) {
      if (errorCode) *errorCode = @"unavailable";
      return NO;
    }
    _queuePausedByUser = NO;
    _queueState = @"playing";
    _queueSequence++;
    [_queuePlayer playImmediatelyAtRate:(float)_queueSpeed];
    [self endBackgroundTransitionTask];
    [self registerRemoteCommands];
    [self updateNowPlayingInfo];
    return YES;
  }
  if ([action isEqualToString:@"pause"]) {
    _queueRepeatToken++;
    _queueRepeatWaiting = NO;
    _queuePausedByUser = YES;
    _queueState = @"paused";
    _queueSequence++;
    [_queuePlayer pause];
    [self endBackgroundTransitionTask];
    [self deactivateQueueAudioSession];
    [self updateRemoteCommandStates];
    [self updateNowPlayingInfo];
    return YES;
  }
  if ([action isEqualToString:@"seek"]) {
    return [self seekQueueTimelineMs:std::llround(value)];
  }
  if ([action isEqualToString:@"seekItem"]) {
    NSInteger idx = (NSInteger)std::llround(value);
    if (idx < 0 || idx >= (NSInteger)_queueItems.count) {
      if (errorCode) *errorCode = @"unavailable";
      return NO;
    }
    BOOL shouldPlay = !_queuePausedByUser && ![_queueState isEqualToString:@"paused"] &&
        ![_queueState isEqualToString:@"interrupted"];
    return [self rebuildQueueFromIndex:idx offsetMs:0 autoPlay:shouldPlay];
  }
  if ([action isEqualToString:@"next"]) {
    NSInteger idx = [self activeQueueIndex];
    BOOL canLoop = _queueRepeatAll && _queueCompleteArticle;
    if (idx + 1 < (NSInteger)_queueItems.count) {
      return [self rebuildQueueFromIndex:idx + 1 offsetMs:0 autoPlay:!_queuePausedByUser];
    }
    if (canLoop) {
      return [self rebuildQueueFromIndex:0 offsetMs:0 autoPlay:!_queuePausedByUser];
    }
    return NO;
  }
  if ([action isEqualToString:@"prev"]) {
    NSInteger idx = [self activeQueueIndex];
    BOOL canLoop = _queueRepeatAll && _queueCompleteArticle;
    if (idx > 0) {
      return [self rebuildQueueFromIndex:idx - 1 offsetMs:0 autoPlay:!_queuePausedByUser];
    }
    if (canLoop) {
      return [self rebuildQueueFromIndex:(NSInteger)_queueItems.count - 1 offsetMs:0 autoPlay:!_queuePausedByUser];
    }
    return NO;
  }
  if ([action isEqualToString:@"speed"]) {
    if (value < 0.749 || value > 1.501) {
      if (errorCode) *errorCode = @"unavailable";
      return NO;
    }
    _queueSpeed = [self snapRate:value];
    _queueSequence++;
    if ([_queueState isEqualToString:@"playing"] && !_queueRepeatWaiting) {
      _queuePlayer.rate = (float)_queueSpeed;
    }
    [self updateNowPlayingInfo];
    return YES;
  }
  if ([action isEqualToString:@"repeat"]) {
    _queueRepeatAll = (value == 1.0) && _queueCompleteArticle;
    if (!_queueRepeatAll && _queueRepeatWaiting) {
      _queueRepeatToken++;
      _queueRepeatWaiting = NO;
      _queueEnded = YES;
      _queueState = @"completed";
      [self endBackgroundTransitionTask];
      [self clearNowPlayingAndRemoteCommands];
      [self deactivateQueueAudioSession];
    } else {
      [self updateRemoteCommandStates];
    }
    _queueSequence++;
    return YES;
  }
  if (errorCode) *errorCode = @"unavailable";
  return NO;
}

- (NSString *)queueSnapshotJSON
{
  NSInteger idx = MAX(0, [self activeQueueIndex]);
  long long itemPos = [self currentQueueItemPositionMs:idx];
  long long prefix = (idx < (NSInteger)_queuePrefixSums.count) ? [_queuePrefixSums[idx] longLongValue] : 0;
  NSMutableDictionary *payload = [NSMutableDictionary dictionaryWithDictionary:@{
    @"state" : _queueState ?: @"stopped",
    @"itemIndex" : @(idx),
    @"itemPositionMs" : @(itemPos),
    @"timelinePositionMs" : @(prefix + itemPos),
    @"totalDurationMs" : @(_queueTotalDurationMs),
    @"speed" : @([self snapRate:_queueSpeed]),
    @"repeatAll" : @(_queueRepeatAll),
    @"sequence" : @(_queueSequence),
  }];
  if (_queueErrorCode) payload[@"errorCode"] = _queueErrorCode;
  return AudioJSON(payload);
}

- (void)releaseQueuePlayer
{
  NSString *endedSession = _queueSession;
  _queueRepeatToken++;
  _queueRepeatWaiting = NO;
  [_queuePlayer pause];
  [_queuePlayer removeAllItems];
  _queuePlayer = nil;
  _queueSession = nil;
  _queueItems = nil;
  _queuePrefixSums = nil;
  [_queueItemIndex removeAllObjects];
  _queueNextEnqueueIndex = 0;
  _queueIndex = 0;
  _queueTotalDurationMs = 0;
  _queuePausedByUser = NO;
  _queueEnded = NO;
  _queueState = nil;
  _queueErrorCode = nil;
  [self clearNowPlayingAndRemoteCommands];
  if (endedSession) {
    [GStudyWidgetBridge.shared endLiveActivity:endedSession];
  }
  [self deactivateQueueAudioSession];
  [self endBackgroundTransitionTask];
}

- (void)queueStart:(NSString *)session payloadJson:(NSString *)payloadJson
           resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self->_recordOwner) {
      reject(@"cancelled", @"Audio session is unavailable during recording", nil);
      return;
    }
    NSData *raw = [payloadJson dataUsingEncoding:NSUTF8StringEncoding];
    NSDictionary *payload = raw ? [NSJSONSerialization JSONObjectWithData:raw options:0 error:nullptr] : nil;
    NSArray *items = [payload isKindOfClass:NSDictionary.class] ? payload[@"items"] : nil;
    if (![items isKindOfClass:NSArray.class] || items.count == 0) {
      reject(@"missing", @"Queue has no playable items", nil);
      return;
    }
    [self releasePlayer];
    [self releaseQueuePlayer];
    NSMutableArray<NSDictionary *> *validated = [NSMutableArray arrayWithCapacity:items.count];
    NSMutableArray<NSNumber *> *prefixSums = [NSMutableArray arrayWithCapacity:items.count];
    long long runningTotal = 0;
    for (id entry in items) {
      if (![entry isKindOfClass:NSDictionary.class]) {
        [self releaseQueuePlayer];
        reject(@"unavailable", @"Invalid queue item", nil);
        return;
      }
      NSString *fileId = entry[@"fileId"];
      NSNumber *durationNum = entry[@"durationMs"];
      NSString *label = [entry[@"label"] isKindOfClass:NSString.class] ? entry[@"label"] : @"";
      NSURL *url = [fileId isKindOfClass:NSString.class] ? AudioFile(fileId) : nil;
      if (!url || ![NSFileManager.defaultManager fileExistsAtPath:url.path]) {
        [self releaseQueuePlayer];
        reject(@"missing", @"Queued audio file is missing", nil);
        return;
      }
      long long dur = [durationNum isKindOfClass:NSNumber.class] ? durationNum.longLongValue : 0;
      if (dur <= 0) {
        AVAudioPlayer *probe = [[AVAudioPlayer alloc] initWithContentsOfURL:url error:nullptr];
        dur = std::llround(probe.duration * 1000.0);
      }
      if (dur <= 0) {
        [self releaseQueuePlayer];
        reject(@"unavailable", @"Queued audio could not be prepared", nil);
        return;
      }
      [prefixSums addObject:@(runningTotal)];
      runningTotal += dur;
      NSMutableDictionary *validatedItem = [@{
        @"fileId" : fileId,
        @"durationMs" : @(dur),
        @"label" : label,
        @"url" : url,
      } mutableCopy];
      if (entry[@"startMs"] || entry[@"endMs"]) {
        NSNumber *start = entry[@"startMs"], *end = entry[@"endMs"];
        AVAudioPlayer *probe = [[AVAudioPlayer alloc] initWithContentsOfURL:url error:nullptr];
        if (![start isKindOfClass:NSNumber.class] || ![end isKindOfClass:NSNumber.class] || !std::isfinite(start.doubleValue) || !std::isfinite(end.doubleValue) || std::floor(start.doubleValue) != start.doubleValue || std::floor(end.doubleValue) != end.doubleValue || start.doubleValue < 0 || end.doubleValue <= start.doubleValue || end.doubleValue > probe.duration * 1000 + 1 || end.longLongValue - start.longLongValue != dur) {
          [self releaseQueuePlayer]; reject(@"unavailable", @"Invalid sentence audio range", nil); return;
        }
        validatedItem[@"startMs"] = start; validatedItem[@"endMs"] = end;
      }
      [validated addObject:validatedItem];
    }
    double speed = [payload[@"speed"] isKindOfClass:NSNumber.class] ? [payload[@"speed"] doubleValue] : 1.0;
    if (!std::isfinite(speed) || speed < 0.749 || speed > 1.501) speed = 1.0;
    BOOL completeArticle = [payload[@"completeArticle"] boolValue];
    BOOL repeatAll = [payload[@"repeatAll"] boolValue] && completeArticle;
    BOOL paused = [payload[@"paused"] boolValue];
    NSInteger startIndex = [payload[@"startIndex"] isKindOfClass:NSNumber.class] ? [payload[@"startIndex"] integerValue] : 0;
    long long startOffsetMs = [payload[@"startPositionMs"] isKindOfClass:NSNumber.class] ? [payload[@"startPositionMs"] longLongValue] : 0;
    self->_queueSession = [session copy];
    self->_queueItems = validated;
    self->_queuePrefixSums = prefixSums;
    self->_queueTotalDurationMs = runningTotal;
    self->_queueSpeed = [self snapRate:speed];
    self->_queueCompleteArticle = completeArticle;
    self->_queueRepeatAll = repeatAll;
    self->_queuePausedByUser = paused;
    self->_queueSequence = 0;
    self->_queueErrorCode = nil;
    if (![self rebuildQueueFromIndex:startIndex offsetMs:startOffsetMs autoPlay:!paused]) {
      [self releaseQueuePlayer];
      reject(@"unavailable", @"Audio playback is unavailable", nil);
      return;
    }
    resolve([self queueSnapshotJSON]);
  });
}

- (void)queueControl:(NSString *)session action:(NSString *)action value:(double)value
             resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if (![self->_queueSession isEqualToString:session]) {
      reject(@"cancelled", @"Queue session is no longer active", nil);
      return;
    }
    NSString *errorCode = nil;
    if (![self applyQueueCommand:action value:value errorCode:&errorCode]) {
      reject(errorCode ?: @"unavailable", @"Queue command failed", nil);
      return;
    }
    resolve([self queueSnapshotJSON]);
  });
}

- (void)queueAppend:(NSString *)session itemsJson:(NSString *)itemsJson
            resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if (![self->_queueSession isEqualToString:session] || !self->_queueItems) {
      reject(@"cancelled", @"Queue session is no longer active", nil);
      return;
    }
    NSData *raw = [itemsJson dataUsingEncoding:NSUTF8StringEncoding];
    NSArray *items = raw ? [NSJSONSerialization JSONObjectWithData:raw options:0 error:nullptr] : nil;
    if (![items isKindOfClass:NSArray.class]) {
      reject(@"unavailable", @"Invalid queue items", nil);
      return;
    }
    NSMutableArray<NSDictionary *> *stagedItems = [NSMutableArray array];
    for (id entry in items) {
      if (![entry isKindOfClass:NSDictionary.class]) continue;
      NSString *fileId = entry[@"fileId"];
      NSNumber *durationNum = entry[@"durationMs"];
      NSString *label = [entry[@"label"] isKindOfClass:NSString.class] ? entry[@"label"] : @"";
      NSURL *url = [fileId isKindOfClass:NSString.class] ? AudioFile(fileId) : nil;
      if (!url || ![NSFileManager.defaultManager fileExistsAtPath:url.path]) {
        reject(@"missing", @"Appended audio file is missing", nil);
        return;
      }
      long long dur = [durationNum isKindOfClass:NSNumber.class] ? durationNum.longLongValue : 0;
      if (dur <= 0) {
        AVAudioPlayer *probe = [[AVAudioPlayer alloc] initWithContentsOfURL:url error:nullptr];
        dur = std::llround(probe.duration * 1000.0);
      }
      if (dur <= 0) continue;
      NSMutableDictionary *appendedItem = [@{
        @"fileId" : fileId,
        @"durationMs" : @(dur),
        @"label" : label,
        @"url" : url,
      } mutableCopy];
      if (entry[@"startMs"] || entry[@"endMs"]) {
        NSNumber *start = entry[@"startMs"], *end = entry[@"endMs"];
        AVAudioPlayer *probe = [[AVAudioPlayer alloc] initWithContentsOfURL:url error:nullptr];
        if (![start isKindOfClass:NSNumber.class] || ![end isKindOfClass:NSNumber.class] || !std::isfinite(start.doubleValue) || !std::isfinite(end.doubleValue) || std::floor(start.doubleValue) != start.doubleValue || std::floor(end.doubleValue) != end.doubleValue || start.doubleValue < 0 || end.doubleValue <= start.doubleValue || end.doubleValue > probe.duration * 1000 + 1 || end.longLongValue - start.longLongValue != dur) {
          reject(@"unavailable", @"Invalid sentence audio range", nil); return;
        }
        appendedItem[@"startMs"] = start; appendedItem[@"endMs"] = end;
      }
      [stagedItems addObject:appendedItem];
    }
    for (NSDictionary *entry in stagedItems) {
      [self->_queuePrefixSums addObject:@(self->_queueTotalDurationMs)];
      self->_queueTotalDurationMs += [entry[@"durationMs"] longLongValue];
      [self->_queueItems addObject:entry];
    }
    [self refillQueueWindow];
    self->_queueSequence++;
    [self updateRemoteCommandStates];
    [self updateNowPlayingInfo];
    resolve([self queueSnapshotJSON]);
  });
}

- (void)queueStop:(NSString *)session resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if ([self->_queueSession isEqualToString:session]) {
      [self releaseQueuePlayer];
    }
    resolve(nil);
  });
}

- (void)reviewActivitySync:(NSString *)payloadJson resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [GStudyWidgetBridge.shared syncReviewActivity:payloadJson completion:^(NSString *status) {
    resolve(status);
  }];
}

- (void)widgetReadPrivacy:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve([GStudyWidgetBridge.shared readPrivacyJSON]);
}

- (void)widgetSetLiveActivity:(double)enabled resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve([GStudyWidgetBridge.shared setLiveActivity:(enabled != 0.0)]);
}

- (void)widgetSetLockContent:(double)enabled reconfirmOnly:(double)reconfirmOnly
                     resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve([GStudyWidgetBridge.shared setLockContent:(enabled != 0.0) reconfirmOnly:(reconfirmOnly != 0.0)]);
}

- (void)widgetHandleRestore:(NSString *)outcome resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve([GStudyWidgetBridge.shared handleRestore:outcome]);
}

- (void)widgetPublishSnapshot:(NSString *)snapshotJson resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  resolve([GStudyWidgetBridge.shared publishSnapshot:snapshotJson]);
}

- (void)widgetUpdateQueueMetadata:(NSString *)metadataJson resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [GStudyWidgetBridge.shared updateQueueMetadata:metadataJson];
  resolve(nil);
}

- (void)queueItemDidPlayToEnd:(NSNotification *)notification
{
  AVPlayerItem *finished = notification.object;
  if (![finished isKindOfClass:AVPlayerItem.class]) return;
  dispatch_async(dispatch_get_main_queue(), ^{
    if (!self->_queuePlayer || !self->_queueSession) return;
    NSNumber *idxNum = [self->_queueItemIndex objectForKey:finished];
    if (!idxNum) return;
    [self->_queueItemIndex removeObjectForKey:finished];
    NSInteger finishedIndex = idxNum.integerValue;
    if (finishedIndex + 1 < (NSInteger)self->_queueItems.count) {
      self->_queueIndex = finishedIndex + 1;
      self->_queueSequence++;
      [self refillQueueWindow];
      if ([self->_queueState isEqualToString:@"playing"] && !self->_queuePausedByUser) {
        self->_queuePlayer.rate = (float)self->_queueSpeed;
      }
      [self updateRemoteCommandStates];
      [self updateNowPlayingInfo];
      return;
    }
    self->_queueRepeatToken++;
    if (self->_queueRepeatAll && self->_queueCompleteArticle && !self->_queuePausedByUser) {
      self->_queueRepeatWaiting = YES;
      self->_queueState = @"playing";
      self->_queueSequence++;
      NSString *session = [self->_queueSession copy];
      NSInteger token = self->_queueRepeatToken;
      [self beginBackgroundTransitionTask];
      [self updateRemoteCommandStates];
      [self updateNowPlayingInfoAtPositionMs:self->_queueTotalDurationMs rate:0.0];
      dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(QueueRepeatDelaySeconds * NSEC_PER_SEC)),
                     dispatch_get_main_queue(), ^{
        if ([self->_queueSession isEqualToString:session] &&
            self->_queueRepeatToken == token &&
            self->_queueRepeatWaiting &&
            self->_queueRepeatAll &&
            !self->_queuePausedByUser) {
          [self rebuildQueueFromIndex:0 offsetMs:0 autoPlay:YES];
        }
      });
    } else {
      self->_queueState = @"completed";
      self->_queueEnded = YES;
      self->_queueSequence++;
      [self endBackgroundTransitionTask];
      [self clearNowPlayingAndRemoteCommands];
      [self deactivateQueueAudioSession];
    }
  });
}

- (void)queueItemFailed:(NSNotification *)notification
{
  AVPlayerItem *failedItem = notification.object;
  if (![failedItem isKindOfClass:AVPlayerItem.class]) return;
  dispatch_async(dispatch_get_main_queue(), ^{
    if (!self->_queuePlayer || ![self->_queueItemIndex objectForKey:failedItem]) return;
    self->_queueState = @"failed";
    self->_queueErrorCode = @"unavailable";
    self->_queueSequence++;
    [self->_queuePlayer pause];
    [self clearNowPlayingAndRemoteCommands];
    [self deactivateQueueAudioSession];
    [self endBackgroundTransitionTask];
  });
}

- (MPRemoteCommandHandlerStatus)handleRemotePlay:(MPRemoteCommandEvent *)event
{
  if (!_queueSession || _queueEnded) return MPRemoteCommandHandlerStatusNoSuchContent;
  return [self applyQueueCommand:@"play" value:0 errorCode:nullptr]
      ? MPRemoteCommandHandlerStatusSuccess
      : MPRemoteCommandHandlerStatusCommandFailed;
}

- (MPRemoteCommandHandlerStatus)handleRemotePause:(MPRemoteCommandEvent *)event
{
  if (!_queueSession || _queueEnded) return MPRemoteCommandHandlerStatusNoSuchContent;
  return [self applyQueueCommand:@"pause" value:0 errorCode:nullptr]
      ? MPRemoteCommandHandlerStatusSuccess
      : MPRemoteCommandHandlerStatusCommandFailed;
}

- (MPRemoteCommandHandlerStatus)handleRemoteTogglePlayPause:(MPRemoteCommandEvent *)event
{
  if (!_queueSession || _queueEnded) return MPRemoteCommandHandlerStatusNoSuchContent;
  NSString *cmd = [_queueState isEqualToString:@"playing"] ? @"pause" : @"play";
  return [self applyQueueCommand:cmd value:0 errorCode:nullptr]
      ? MPRemoteCommandHandlerStatusSuccess
      : MPRemoteCommandHandlerStatusCommandFailed;
}

- (MPRemoteCommandHandlerStatus)handleRemoteNext:(MPRemoteCommandEvent *)event
{
  if (!_queueSession || _queueEnded) return MPRemoteCommandHandlerStatusNoSuchContent;
  return [self applyQueueCommand:@"next" value:0 errorCode:nullptr]
      ? MPRemoteCommandHandlerStatusSuccess
      : MPRemoteCommandHandlerStatusNoSuchContent;
}

- (MPRemoteCommandHandlerStatus)handleRemotePrev:(MPRemoteCommandEvent *)event
{
  if (!_queueSession || _queueEnded) return MPRemoteCommandHandlerStatusNoSuchContent;
  return [self applyQueueCommand:@"prev" value:0 errorCode:nullptr]
      ? MPRemoteCommandHandlerStatusSuccess
      : MPRemoteCommandHandlerStatusNoSuchContent;
}

- (MPRemoteCommandHandlerStatus)handleRemoteStop:(MPRemoteCommandEvent *)event
{
  if (!_queueSession) return MPRemoteCommandHandlerStatusNoSuchContent;
  _queueState = @"stopped";
  _queueEnded = YES;
  _queueSequence++;
  [_queuePlayer pause];
  [self clearNowPlayingAndRemoteCommands];
  [self deactivateQueueAudioSession];
  [self endBackgroundTransitionTask];
  return MPRemoteCommandHandlerStatusSuccess;
}

- (MPRemoteCommandHandlerStatus)handleRemoteSeek:(MPChangePlaybackPositionCommandEvent *)event
{
  if (!_queueSession || _queueEnded) return MPRemoteCommandHandlerStatusNoSuchContent;
  return [self applyQueueCommand:@"seek" value:(event.positionTime * 1000.0) errorCode:nullptr]
      ? MPRemoteCommandHandlerStatusSuccess
      : MPRemoteCommandHandlerStatusCommandFailed;
}

- (MPRemoteCommandHandlerStatus)handleRemoteChangeRate:(MPChangePlaybackRateCommandEvent *)event
{
  if (!_queueSession || _queueEnded) return MPRemoteCommandHandlerStatusNoSuchContent;
  double rate = [self snapRate:event.playbackRate];
  return [self applyQueueCommand:@"speed" value:rate errorCode:nullptr]
      ? MPRemoteCommandHandlerStatusSuccess
      : MPRemoteCommandHandlerStatusCommandFailed;
}

- (void)mediaServicesReset:(NSNotification *)notification
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [self cancelCapture];
    [self releasePlayer];
    if (self->_queueSession) {
      self->_queueState = @"failed";
      self->_queueErrorCode = @"unavailable";
      self->_queueSequence++;
      [self->_queuePlayer pause];
      [self clearNowPlayingAndRemoteCommands];
      self->_queueActivated = NO;
      [self endBackgroundTransitionTask];
    }
  });
}

- (void)backgrounded:(NSNotification *)notification
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [self cancelCapture];
    if (![self->_owner hasPrefix:BackgroundMaterialSessionPrefix]) {
      [self releasePlayer];
    } else if (self->_activated && !self->_player.playing) {
      [self beginBackgroundTransitionTask];
    }
  });
}

- (void)interrupted:(NSNotification *)notification
{
  NSInteger type = [notification.userInfo[AVAudioSessionInterruptionTypeKey] integerValue];
  if (type == AVAudioSessionInterruptionTypeBegan) {
    dispatch_async(dispatch_get_main_queue(), ^{
      [self cancelCapture];
      [self->_player pause];
      [self deactivate];
      [self endBackgroundTransitionTask];
      if (self->_queueSession && !self->_queueEnded) {
        self->_queueRepeatToken++;
        self->_queueRepeatWaiting = NO;
        self->_queueState = @"interrupted";
        self->_queueSequence++;
        [self->_queuePlayer pause];
        [self deactivateQueueAudioSession];
        [self updateRemoteCommandStates];
        [self updateNowPlayingInfo];
      }
    });
  } else if (type == AVAudioSessionInterruptionTypeEnded) {
    NSUInteger options = [notification.userInfo[AVAudioSessionInterruptionOptionKey] unsignedIntegerValue];
    dispatch_async(dispatch_get_main_queue(), ^{
      if (self->_queueSession &&
          !self->_queueEnded &&
          [self->_queueState isEqualToString:@"interrupted"] &&
          !self->_queuePausedByUser &&
          (options & AVAudioSessionInterruptionOptionShouldResume)) {
        [self applyQueueCommand:@"play" value:0 errorCode:nullptr];
      }
    });
  }
}

- (void)routeChanged:(NSNotification *)notification
{
  if ([notification.userInfo[AVAudioSessionRouteChangeReasonKey] integerValue] == AVAudioSessionRouteChangeReasonOldDeviceUnavailable) {
    dispatch_async(dispatch_get_main_queue(), ^{
      [self cancelCapture];
      [self->_player pause];
      [self deactivate];
      [self endBackgroundTransitionTask];
      if (self->_queueSession && !self->_queueEnded) {
        self->_queueRepeatToken++;
        self->_queueRepeatWaiting = NO;
        self->_queuePausedByUser = YES;
        self->_queueState = @"paused";
        self->_queueSequence++;
        [self->_queuePlayer pause];
        [self deactivateQueueAudioSession];
        [self updateRemoteCommandStates];
        [self updateNowPlayingInfo];
      }
    });
  }
}

- (void)invalidate
{
  [NSNotificationCenter.defaultCenter removeObserver:self];
  dispatch_async(dispatch_get_main_queue(), ^{
    [self->_learningDownload cancel];
    if (self->_learningNetwork) { nw_path_monitor_cancel(self->_learningNetwork); self->_learningNetwork = nil; }
    [self->_dictionaryDownload cancel];
    [self->_modelFileDownload cancel];
    [self cancelCapture];
    [self releasePlayer];
    [self releaseQueuePlayer];
  });
}
@end
