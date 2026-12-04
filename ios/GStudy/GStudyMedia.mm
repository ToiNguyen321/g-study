#include <cmath>
#import <AVFoundation/AVFoundation.h>
#import <CommonCrypto/CommonDigest.h>
#import <MediaPlayer/MediaPlayer.h>
#import <React/RCTInvalidating.h>
#import <React/RCTUtils.h>
#import <ReactCodegen/GStudyGeminiSpec/GStudyGeminiSpec.h>
#import <UIKit/UIKit.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#if __has_include("GStudy-Swift.h")
#import "GStudy-Swift.h"
#else
@interface GStudyWidgetBridge : NSObject
@property(class, nonatomic, readonly) GStudyWidgetBridge *shared;
- (BOOL)isLockContentAllowed;
- (NSString *)readPrivacyJSON;
- (NSString *)setLiveActivity:(BOOL)enabled;
- (NSString *)setLockContent:(BOOL)enabled reconfirmOnly:(BOOL)reconfirmOnly;
- (NSString *)handleRestore:(NSString *)outcome;
- (NSString *)publishSnapshot:(NSString *)snapshotJson;
- (void)updateQueueMetadata:(NSString *)metadataJson;
- (void)syncLiveActivity:(NSString *)sessionId
               itemIndex:(NSInteger)itemIndex
              rangeLabel:(NSString *)rangeLabel
                   speed:(double)speed
                 playing:(BOOL)playing
                  paused:(BOOL)paused
             interrupted:(BOOL)interrupted
                   ended:(BOOL)ended;
- (void)endLiveActivity:(NSString *)sessionId;
@end
#endif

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

@interface GStudyMedia : NSObject <NativeGStudyMediaSpec, RCTInvalidating, AVAudioPlayerDelegate, AVAudioRecorderDelegate, UIDocumentPickerDelegate>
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
    } else if ([action isEqualToString:@"speed"] && value >= 0.849 && value <= 1.251) {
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
    NSURL *url = urls.firstObject;
    if (!url) {
      resolve(NSNull.null);
      return;
    }
    dispatch_async(_files, ^{
      BOOL scoped = [url startAccessingSecurityScopedResource];
      NSFileHandle *handle = [NSFileHandle fileHandleForReadingFromURL:url error:nil];
      NSError *error = nil;
      NSData *data = handle ? [handle readDataUpToLength:BackupMaxBytes + 1 error:&error] : nil;
      [handle closeFile];
      if (scoped) [url stopAccessingSecurityScopedResource];
      if (!handle || error || data.length == 0 || data.length > BackupMaxBytes) {
        reject(@"storage", @"Backup archive could not be read", nil);
      } else {
        resolve([data base64EncodedStringWithOptions:0]);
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
    MPMediaItemPropertyTitle : @"GStudy",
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
  center.changePlaybackRateCommand.supportedPlaybackRates =
      @[@0.85, @0.9, @0.95, @1.0, @1.05, @1.1, @1.15, @1.2, @1.25];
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
    AVPlayerItem *item = [AVPlayerItem playerItemWithURL:url];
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
    if (value < 0.849 || value > 1.251) {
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
      [validated addObject:@{
        @"fileId" : fileId,
        @"durationMs" : @(dur),
        @"label" : label,
        @"url" : url,
      }];
    }
    double speed = [payload[@"speed"] isKindOfClass:NSNumber.class] ? [payload[@"speed"] doubleValue] : 1.0;
    if (!std::isfinite(speed) || speed < 0.849 || speed > 1.251) speed = 1.0;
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
      [self->_queuePrefixSums addObject:@(self->_queueTotalDurationMs)];
      self->_queueTotalDurationMs += dur;
      [self->_queueItems addObject:@{
        @"fileId" : fileId,
        @"durationMs" : @(dur),
        @"label" : label,
        @"url" : url,
      }];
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
    [self cancelCapture];
    [self releasePlayer];
    [self releaseQueuePlayer];
  });
}
@end
