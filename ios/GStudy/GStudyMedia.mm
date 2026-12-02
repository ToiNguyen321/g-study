#include <cmath>
#import <AVFoundation/AVFoundation.h>
#import <CommonCrypto/CommonDigest.h>
#import <React/RCTInvalidating.h>
#import <ReactCodegen/GStudyGeminiSpec/GStudyGeminiSpec.h>
#import <UIKit/UIKit.h>

static const NSUInteger AudioMaxBytes = 3 * 1024 * 1024;
static const NSUInteger RecordingMaxBytes = 2 * 1024 * 1024;
static const NSTimeInterval RecordingLimit = 60;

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

@interface GStudyMedia : NSObject <NativeGStudyMediaSpec, RCTInvalidating, AVAudioPlayerDelegate, AVAudioRecorderDelegate>
@end

@implementation GStudyMedia {
  dispatch_queue_t _files;
  AVAudioPlayer *_player;
  NSString *_owner;
  BOOL _activated;
  BOOL _ended;
  AVAudioRecorder *_recorder;
  NSString *_recordOwner;
  NSString *_recordId;
  BOOL _recordReady;
}

RCT_EXPORT_MODULE(GStudyMedia)

- (instancetype)init
{
  self = [super init];
  if (self) {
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
    if (self->_recordOwner || UIApplication.sharedApplication.applicationState != UIApplicationStateActive) {
      reject(@"cancelled", @"Audio session is no longer active", nil);
      return;
    }
    [self releasePlayer];
    NSURL *file = recording ? RecordingFile(fileId, NO) : AudioFile(fileId);
    if (!file || ![NSFileManager.defaultManager fileExistsAtPath:file.path]) {
      reject(@"missing", @"Audio file is missing", nil);
      return;
    }
    AVAudioPlayer *player = [[AVAudioPlayer alloc] initWithContentsOfURL:file error:nullptr];
    player.enableRate = YES;
    player.delegate = self;
    if (!player || player.duration <= 0 || ![player prepareToPlay]) {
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
    if (!player || ![self->_owner isEqualToString:session] ||
        UIApplication.sharedApplication.applicationState != UIApplicationStateActive) {
      reject(@"cancelled", @"Audio session is no longer active", nil);
      return;
    }
    if (!std::isfinite(value)) {
      reject(@"unavailable", @"Invalid audio action", nil);
      return;
    }
    if ([action isEqualToString:@"play"]) {
      AVAudioSession *audioSession = AVAudioSession.sharedInstance;
      if (![audioSession setCategory:AVAudioSessionCategoryPlayback mode:AVAudioSessionModeSpokenAudio
                             options:0 error:nullptr] || ![audioSession setActive:YES error:nullptr]) {
        reject(@"unavailable", @"Audio playback is unavailable", nil);
        return;
      }
      self->_activated = YES;
      if (self->_ended) player.currentTime = 0;
      self->_ended = NO;
      if (![player play]) {
        [self deactivate];
        reject(@"unavailable", @"Audio playback is unavailable", nil);
        return;
      }
    } else if ([action isEqualToString:@"pause"]) {
      [player pause];
      [self deactivate];
    } else if ([action isEqualToString:@"seek"]) {
      player.currentTime = MIN(MAX(0, value / 1000), player.duration);
      self->_ended = player.currentTime >= player.duration;
    } else if ([action isEqualToString:@"speed"] && (value == 0.75 || value == 1 || value == 1.25)) {
      player.rate = value;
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
  return AudioJSON(@{
    @"durationMs" : @(std::llround(_player.duration * 1000)),
    @"positionMs" : @(std::llround((_ended ? _player.duration : _player.currentTime) * 1000)),
    @"playing" : @(_player.playing), @"speed" : @(_player.rate), @"looping" : @(_player.numberOfLoops < 0)
  });
}

- (void)deactivate
{
  if (!_activated) return;
  _activated = NO;
  [AVAudioSession.sharedInstance setActive:NO
    withOptions:AVAudioSessionSetActiveOptionNotifyOthersOnDeactivation error:nullptr];
}

- (void)releasePlayer
{
  [_player stop];
  _player = nil;
  _owner = nil;
  _ended = NO;
  [self deactivate];
}

- (void)audioPlayerDidFinishPlaying:(AVAudioPlayer *)player successfully:(BOOL)success
{
  if (player == _player) {
    _ended = YES;
    [self deactivate];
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

- (void)backgrounded:(NSNotification *)notification
{
  dispatch_async(dispatch_get_main_queue(), ^{ [self cancelCapture]; [self releasePlayer]; });
}

- (void)interrupted:(NSNotification *)notification
{
  if ([notification.userInfo[AVAudioSessionInterruptionTypeKey] integerValue] == AVAudioSessionInterruptionTypeBegan) {
    dispatch_async(dispatch_get_main_queue(), ^{ [self cancelCapture]; [self->_player pause]; [self deactivate]; });
  }
}

- (void)routeChanged:(NSNotification *)notification
{
  if ([notification.userInfo[AVAudioSessionRouteChangeReasonKey] integerValue] == AVAudioSessionRouteChangeReasonOldDeviceUnavailable) {
    dispatch_async(dispatch_get_main_queue(), ^{ [self cancelCapture]; [self->_player pause]; [self deactivate]; });
  }
}

- (void)invalidate
{
  [NSNotificationCenter.defaultCenter removeObserver:self];
  dispatch_async(dispatch_get_main_queue(), ^{ [self cancelCapture]; [self releasePlayer]; });
}
@end
