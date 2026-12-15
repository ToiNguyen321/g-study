#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <CommonCrypto/CommonDigest.h>
#import <React/RCTInvalidating.h>
#import <ReactCodegen/GStudyNativeSpec/GStudyNativeSpec.h>
#import <GStudyPronunciationCore/bindings/acoustic-engine.h>
#import <GStudyPronunciationCore/bindings/ios/recording-decoder.h>
#include <atomic>
#include <cmath>
#include <sys/stat.h>
#include <TargetConditionals.h>

static BOOL PronunciationDirectory(NSURL *url) {
  struct stat info = {};
  return url && [url.path isEqualToString:url.path.stringByResolvingSymlinksInPath] &&
    lstat(url.path.fileSystemRepresentation, &info) == 0 && S_ISDIR(info.st_mode);
}
static BOOL PronunciationFile(NSURL *url, NSUInteger bytes, NSString *hash) {
  struct stat info = {};
  if (![url.path isEqualToString:url.path.stringByResolvingSymlinksInPath] ||
      lstat(url.path.fileSystemRepresentation, &info) || !S_ISREG(info.st_mode) || info.st_size != (off_t)bytes) return NO;
  NSInputStream *stream = [NSInputStream inputStreamWithURL:url];
  [stream open];
  CC_SHA256_CTX context; CC_SHA256_Init(&context);
  unsigned char block[32768], digest[CC_SHA256_DIGEST_LENGTH];
  NSUInteger total = 0; NSInteger count = 0;
  while ((count = [stream read:block maxLength:sizeof(block)]) > 0) {
    total += count;
    if (total > bytes) { [stream close]; return NO; }
    CC_SHA256_Update(&context, block, (CC_LONG)count);
  }
  [stream close];
  if (count < 0 || total != bytes) return NO;
  CC_SHA256_Final(digest, &context);
  NSMutableString *hex = [NSMutableString stringWithCapacity:64];
  for (unsigned char value : digest) [hex appendFormat:@"%02x", value];
  return [hex isEqualToString:hash];
}
static BOOL PronunciationInteger(id value, int64_t *output) {
  if (![value isKindOfClass:NSNumber.class] || CFGetTypeID((__bridge CFTypeRef)value) == CFBooleanGetTypeID()) return NO;
  double number = [value doubleValue];
  if (!std::isfinite(number) || std::floor(number) != number || number < 1 || number > 9007199254740991.0) return NO;
  *output = [value longLongValue]; return YES;
}
static BOOL PronunciationSupported(void) {
#if defined(__arm64__) && !TARGET_OS_SIMULATOR
  return YES;
#else
  return NO;
#endif
}

@interface GStudyPronunciation : NSObject <NativeGStudyPronunciationSpec, RCTInvalidating>
@end
@implementation GStudyPronunciation {
  dispatch_queue_t _worker;
  std::atomic<bool> _foreground;
  std::atomic<bool> _invalidated;
  std::atomic<uint64_t> _epoch;
  id _activeObserver;
  id _inactiveObserver;
}
RCT_EXPORT_MODULE(GStudyPronunciation)
+ (BOOL)requiresMainQueueSetup { return YES; }
- (instancetype)init {
  if ((self = [super init])) {
    _worker = dispatch_queue_create("com.gstudy.pronunciation", DISPATCH_QUEUE_SERIAL);
    _foreground = UIApplication.sharedApplication.applicationState == UIApplicationStateActive;
    _invalidated = false; _epoch = 0;
    __weak GStudyPronunciation *weakSelf = self;
    _activeObserver = [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationDidBecomeActiveNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *note) {
      GStudyPronunciation *strongSelf = weakSelf; if (strongSelf) strongSelf->_foreground = true;
    }];
    _inactiveObserver = [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationWillResignActiveNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *note) {
      GStudyPronunciation *strongSelf = weakSelf; if (strongSelf) { strongSelf->_foreground = false; strongSelf->_epoch.fetch_add(1); }
    }];
  }
  return self;
}
- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params {
  return std::make_shared<facebook::react::NativeGStudyPronunciationSpecJSI>(params);
}
- (void)status:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  NSDictionary *status = @{@"supported":@(PronunciationSupported() && !_invalidated.load()), @"engineVersion":[NSString stringWithFormat:@"pronunciada-%s", gstudy::AcousticEngine::revision()]};
  NSData *data = [NSJSONSerialization dataWithJSONObject:status options:0 error:nil];
  resolve([[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding]);
}
- (void)score:(NSString *)requestJson resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  dispatch_async(_worker, ^{
    @autoreleasepool {
      if (self->_invalidated.load() || !PronunciationSupported()) { reject(@"unsupported", @"Pronunciation unavailable", nil); return; }
      const uint64_t epoch = self->_epoch.load();
      auto current = [&]() { return self->_foreground.load() && !self->_invalidated.load() && self->_epoch.load() == epoch; };
      if (!current()) { reject(@"cancelled", @"Pronunciation cancelled", nil); return; }
      NSData *data = [requestJson dataUsingEncoding:NSUTF8StringEncoding];
      if (!data || data.length > 140 * 1024) { reject(@"invalidResult", @"Invalid pronunciation input", nil); return; }
      NSDictionary *input = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
      if (![input isKindOfClass:NSDictionary.class]) { reject(@"invalidResult", @"Invalid pronunciation input", nil); return; }
      NSString *generation = input[@"generation"], *fileId = input[@"fileId"], *checksum = input[@"checksum"], *target = input[@"targetJson"];
      int64_t bytes = 0, duration = 0;
      if (![generation isKindOfClass:NSString.class] || [generation rangeOfString:@"\\Amodel_pronunciation-en_[a-f0-9]{32}\\z" options:NSRegularExpressionSearch].location == NSNotFound ||
          ![fileId isKindOfClass:NSString.class] || ![checksum isKindOfClass:NSString.class] || ![target isKindOfClass:NSString.class] ||
          [target lengthOfBytesUsingEncoding:NSUTF8StringEncoding] > 128 * 1024 || !PronunciationInteger(input[@"byteLength"], &bytes) ||
          !PronunciationInteger(input[@"expectedDurationMs"], &duration)) { reject(@"invalidResult", @"Invalid pronunciation input", nil); return; }
      NSURL *support = [[NSFileManager.defaultManager URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject URLByResolvingSymlinksInPath];
      NSURL *root = [support URLByAppendingPathComponent:@"offline-models" isDirectory:YES];
      NSURL *folder = [root URLByAppendingPathComponent:generation isDirectory:YES];
      NSURL *active = [root URLByAppendingPathComponent:@"active_pronunciation-en"];
      struct stat pointer = {};
      if (!PronunciationDirectory(root) || !PronunciationDirectory(folder) ||
          ![active.path isEqualToString:active.path.stringByResolvingSymlinksInPath] || lstat(active.path.fileSystemRepresentation, &pointer) ||
          !S_ISREG(pointer.st_mode) || pointer.st_size > 128 ||
          ![[NSString stringWithContentsOfURL:active encoding:NSUTF8StringEncoding error:nil] isEqualToString:generation]) { reject(@"modelMissing", @"Pronunciation resource unavailable", nil); return; }
      NSURL *model = [folder URLByAppendingPathComponent:@"model.onnx"], *bundle = [folder URLByAppendingPathComponent:@"pronunciada-en.bin"];
      if (!PronunciationFile(model, 52323977, @"b1daf6225cd93a792c7ea2b7159eb8fed11945a38a0af4deaabea06884228308") ||
          !PronunciationFile(bundle, 8930528, @"54b02d86523bcd26d099c570be59d9f4b4bf528fd1be27da49534065525b5415")) { reject(@"modelMissing", @"Pronunciation resource unavailable", nil); return; }
      try {
      gstudy::DecodedRecording decoded;
      if (bytes > 2 * 1024 * 1024 || !gstudy::DecodeVerifiedRecording(fileId, (NSUInteger)bytes, checksum, duration, &decoded)) { reject(@"engineError", @"Recording could not be decoded or verified", nil); return; }
      if (!current()) { reject(@"cancelled", @"Pronunciation cancelled", nil); return; }
        gstudy::AcousticEngine engine;
        if (!engine.open(model.path.UTF8String, bundle.path.UTF8String)) { reject(@"modelMissing", @"Pronunciation resource unavailable", nil); return; }
        auto result = engine.score(decoded.samples, std::string(target.UTF8String));
        if (!current() || ![[NSString stringWithContentsOfURL:active encoding:NSUTF8StringEncoding error:nil] isEqualToString:generation]) { reject(@"cancelled", @"Pronunciation cancelled", nil); return; }
        if (result.code != gstudy::AcousticResult::Code::ok) { reject(@"engineError", @"Pronunciation operation failed", nil); return; }
        NSString *json = [[NSString alloc] initWithBytes:result.json.data() length:result.json.size() encoding:NSUTF8StringEncoding];
        if (!json) { reject(@"invalidResult", @"Invalid pronunciation result", nil); return; }
        NSData *encoded = [NSJSONSerialization dataWithJSONObject:@{@"json":json, @"durationMs":@(decoded.durationMs)} options:0 error:nil];
        resolve([[NSString alloc] initWithData:encoded encoding:NSUTF8StringEncoding]);
      } catch (...) { reject(@"engineError", @"Pronunciation operation failed", nil); }
    }
  });
}
- (void)createJobId:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  resolve(NSUUID.UUID.UUIDString.lowercaseString);
}
- (void)validatePack:(NSString *)directory resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  dispatch_async(self->_worker, ^{
    if (!PronunciationSupported() || self->_invalidated.load()) { reject(@"unsupported", @"Pronunciation unavailable", nil); return; }
    uint64_t epoch = self->_epoch.load();
    if (!self->_foreground.load() || [directory rangeOfString:@"\\A(stage|model)_pronunciation-en_[a-f0-9]{32}\\z" options:NSRegularExpressionSearch].location == NSNotFound) { reject(@"cancelled", @"Pronunciation cancelled", nil); return; }
    NSURL *support = [[NSFileManager.defaultManager URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject URLByResolvingSymlinksInPath];
    NSURL *root = [support URLByAppendingPathComponent:@"offline-models" isDirectory:YES], *folder = [root URLByAppendingPathComponent:directory isDirectory:YES];
    NSURL *model = [folder URLByAppendingPathComponent:@"model.onnx"], *bundle = [folder URLByAppendingPathComponent:@"pronunciada-en.bin"];
    if (!PronunciationDirectory(root) || !PronunciationDirectory(folder) ||
        !PronunciationFile(model, 52323977, @"b1daf6225cd93a792c7ea2b7159eb8fed11945a38a0af4deaabea06884228308") ||
        !PronunciationFile(bundle, 8930528, @"54b02d86523bcd26d099c570be59d9f4b4bf528fd1be27da49534065525b5415")) { reject(@"modelMissing", @"Pronunciation resource unavailable", nil); return; }
    try {
      gstudy::AcousticEngine engine;
      if (!engine.open(model.path.UTF8String, bundle.path.UTF8String)) { reject(@"modelMissing", @"Pronunciation resource unavailable", nil); return; }
      if (!self->_foreground.load() || self->_epoch.load() != epoch || self->_invalidated.load()) { reject(@"cancelled", @"Pronunciation cancelled", nil); return; }
      resolve(nil);
    } catch (...) { reject(@"engineError", @"Pronunciation operation failed", nil); }
  });
}
- (void)readFrontend:(NSString *)generation resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  dispatch_async(_worker, ^{
    if (![generation isKindOfClass:NSString.class] || [generation rangeOfString:@"\\Amodel_pronunciation-en_[a-f0-9]{32}\\z" options:NSRegularExpressionSearch].location == NSNotFound) { reject(@"modelMissing", @"Pronunciation resource unavailable", nil); return; }
    NSURL *support = [[NSFileManager.defaultManager URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject URLByResolvingSymlinksInPath];
    NSURL *root = [support URLByAppendingPathComponent:@"offline-models" isDirectory:YES];
    NSURL *folder = [root URLByAppendingPathComponent:generation isDirectory:YES];
    NSURL *lex = [folder URLByAppendingPathComponent:@"en.lex.tsv"], *lts = [folder URLByAppendingPathComponent:@"en.lts.tsv"];
    if (!PronunciationDirectory(root) || !PronunciationDirectory(folder) ||
        !PronunciationFile(lex, 3443388, @"204ca59b5ed927da0ebf7335173db84151b605ea833110d6a1309b5b4acab546") ||
        !PronunciationFile(lts, 290562, @"7de9d7556e3505757de4ef01005047c1f58b050f3603c9b78732db10f896ef5e")) { reject(@"modelMissing", @"Pronunciation resource unavailable", nil); return; }
    NSString *words = [NSString stringWithContentsOfURL:lex encoding:NSUTF8StringEncoding error:nil], *table = [NSString stringWithContentsOfURL:lts encoding:NSUTF8StringEncoding error:nil];
    if (!words || !table) { reject(@"modelMissing", @"Pronunciation resource unavailable", nil); return; }
    NSData *result = [NSJSONSerialization dataWithJSONObject:@{@"lexicon":words,@"lts":table} options:0 error:nil];
    resolve([[NSString alloc] initWithData:result encoding:NSUTF8StringEncoding]);
  });
}
- (void)close:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  // A scorer is scoped to its serial work item. This queue barrier observes RAII teardown.
  dispatch_async(_worker, ^{ resolve(nil); });
}
- (void)invalidate {
  _invalidated = true; _foreground = false; _epoch.fetch_add(1);
  if (_activeObserver) [NSNotificationCenter.defaultCenter removeObserver:_activeObserver];
  if (_inactiveObserver) [NSNotificationCenter.defaultCenter removeObserver:_inactiveObserver];
  _activeObserver = nil; _inactiveObserver = nil;
}
@end
