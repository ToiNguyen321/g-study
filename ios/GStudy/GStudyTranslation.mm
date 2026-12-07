// T25 on-device bridge for pinned GoogleMLKit/Translate 9.0.0.
// SDK integration is authorized; compile, model and quality gates remain separate.
#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <MLKitTranslate/MLKitTranslate.h>
#import <MLKitCommon/MLKitCommon.h>
#import <React/RCTInvalidating.h>
#import <ReactCodegen/GStudyGeminiSpec/GStudyGeminiSpec.h>

@interface GStudyTranslation : NSObject <NativeGStudyTranslationSpec, RCTInvalidating>
@property(atomic, assign) BOOL foreground;
@end

@implementation GStudyTranslation {
  dispatch_queue_t _worker;
  MLKTranslator *_translator;
  NSString *_direction;
  BOOL _busy;
  BOOL _managing;
  BOOL _invalidated;
  id _downloadSuccess;
  id _downloadFailure;
  NSProgress *_progress;
  RCTPromiseResolveBlock _downloadResolve;
  RCTPromiseRejectBlock _downloadReject;
  id _downloadToken;
  id _activeObserver;
  id _inactiveObserver;
}

RCT_EXPORT_MODULE(GStudyTranslation)
+ (BOOL)requiresMainQueueSetup { return NO; }
- (instancetype)init {
  if ((self = [super init])) {
    _worker = dispatch_queue_create("com.gstudy.translation", DISPATCH_QUEUE_SERIAL);
    __weak GStudyTranslation *weakSelf = self;
    dispatch_async(dispatch_get_main_queue(), ^{
      GStudyTranslation *strongSelf = weakSelf;
      if (!strongSelf) return;
      strongSelf.foreground = UIApplication.sharedApplication.applicationState == UIApplicationStateActive;
      strongSelf->_activeObserver = [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationDidBecomeActiveNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *note) { weakSelf.foreground = YES; }];
      strongSelf->_inactiveObserver = [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationWillResignActiveNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *note) { weakSelf.foreground = NO; }];
    });
  }
  return self;
}
- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params {
  return std::make_shared<facebook::react::NativeGStudyTranslationSpecJSI>(params);
}
- (BOOL)ready {
  for (MLKTranslateRemoteModel *model in MLKModelManager.modelManager.downloadedTranslateModels) {
    if ([model.language isEqualToString:MLKTranslateLanguageVietnamese]) return YES;
  }
  return NO;
}
- (void)status:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  dispatch_async(_worker, ^{
    if (self->_invalidated) { reject(@"unsupported", @"Translation unavailable", nil); return; }
    NSDictionary *value = @{
      @"supported": @YES, @"ready": @([self ready]),
      @"model": @"GoogleMLKit/Translate-9.0.0:vi:revision-unknown"
    };
    NSData *data = [NSJSONSerialization dataWithJSONObject:value options:0 error:nil];
    resolve([[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding]);
  });
}
- (void)endDownload:(BOOL)success {
  // Called on _worker. The SDK owns the file and transfer; NSProgress cancel
  // is deliberately not exposed as a promise of stopping a network transfer.
  RCTPromiseResolveBlock resolve = _downloadResolve;
  RCTPromiseRejectBlock reject = _downloadReject;
  _downloadResolve = nil; _downloadReject = nil;
  _downloadToken = nil;
  if (_downloadSuccess) [NSNotificationCenter.defaultCenter removeObserver:_downloadSuccess];
  if (_downloadFailure) [NSNotificationCenter.defaultCenter removeObserver:_downloadFailure];
  _downloadSuccess = nil; _downloadFailure = nil; _progress = nil; _managing = NO;
  if (success && !_invalidated && [self ready]) { if (resolve) resolve(nil); }
  else if (reject) reject(@"downloadFailed", @"Translation model download failed", nil);
}
- (void)download:(BOOL)allowCellular resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  dispatch_async(_worker, ^{
    if (self->_invalidated) { reject(@"unsupported", @"Translation unavailable", nil); return; }
    if (self->_busy || self->_managing) { reject(@"busy", @"Translation is busy", nil); return; }
    if ([self ready]) { resolve(nil); return; }
    self->_managing = YES;
    self->_translator = nil; self->_direction = nil;
    self->_downloadResolve = resolve; self->_downloadReject = reject;
    id token = [NSObject new];
    self->_downloadToken = token;
    MLKTranslateRemoteModel *requested = [MLKTranslateRemoteModel translateRemoteModelWithLanguage:MLKTranslateLanguageVietnamese];
    __weak GStudyTranslation *weakSelf = self;
    void (^receive)(NSNotification *, BOOL) = ^(NSNotification *note, BOOL success) {
      MLKTranslateRemoteModel *model = note.userInfo[MLKModelDownloadUserInfoKeyRemoteModel];
      if (![model isKindOfClass:MLKTranslateRemoteModel.class] || ![model.language isEqualToString:requested.language]) return;
      GStudyTranslation *strongSelf = weakSelf;
      if (!strongSelf) return;
      dispatch_async(strongSelf->_worker, ^{
        if (strongSelf->_downloadToken == token) [strongSelf endDownload:success];
      });
    };
    self->_downloadSuccess = [NSNotificationCenter.defaultCenter addObserverForName:MLKModelDownloadDidSucceedNotification object:nil queue:nil usingBlock:^(NSNotification *note) { receive(note, YES); }];
    self->_downloadFailure = [NSNotificationCenter.defaultCenter addObserverForName:MLKModelDownloadDidFailNotification object:nil queue:nil usingBlock:^(NSNotification *note) { receive(note, NO); }];
    MLKModelDownloadConditions *conditions = [[MLKModelDownloadConditions alloc] initWithAllowsCellularAccess:allowCellular allowsBackgroundDownloading:YES];
    self->_progress = [MLKModelManager.modelManager downloadModel:requested conditions:conditions];
  });
}
- (void)remove:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  dispatch_async(_worker, ^{
    if (self->_invalidated) { reject(@"unsupported", @"Translation unavailable", nil); return; }
    if (self->_busy || self->_managing) { reject(@"busy", @"Translation is busy", nil); return; }
    self->_managing = YES;
    self->_translator = nil; self->_direction = nil;
    // English is built in. Only the SDK-managed Vietnamese model is removed.
    MLKTranslateRemoteModel *model = [MLKTranslateRemoteModel translateRemoteModelWithLanguage:MLKTranslateLanguageVietnamese];
    [MLKModelManager.modelManager deleteDownloadedModel:model completion:^(NSError *error) {
      dispatch_async(self->_worker, ^{
        self->_managing = NO;
        if (error || self->_invalidated) reject(@"modelError", @"Translation model removal failed", nil);
        else resolve(nil);
      });
    }];
  });
}
- (void)translate:(NSString *)text sourceLanguage:(NSString *)source targetLanguage:(NSString *)target resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  dispatch_async(_worker, ^{
    BOOL pair = ([source isEqualToString:@"en"] && [target isEqualToString:@"vi"]) || ([source isEqualToString:@"vi"] && [target isEqualToString:@"en"]);
    if (!pair || ![text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet].length) { reject(@"invalidInput", @"Invalid translation input", nil); return; }
    if (text.length > 2000) { reject(@"tooLong", @"Translation input exceeds bounds", nil); return; }
    if (self->_invalidated || !self.foreground) { reject(@"unsupported", @"Translation unavailable", nil); return; }
    if (self->_busy || self->_managing) { reject(@"busy", @"Translation is busy", nil); return; }
    if (![self ready]) { reject(@"modelMissing", @"Translation model missing", nil); return; }
    self->_busy = YES;
    NSString *direction = [source stringByAppendingString:target];
    if (![self->_direction isEqualToString:direction]) {
      // Drop the old translator before allocating one for the other direction.
      self->_translator = nil;
      MLKTranslatorOptions *options = [[MLKTranslatorOptions alloc] initWithSourceLanguage:source targetLanguage:target];
      self->_translator = [MLKTranslator translatorWithOptions:options];
      self->_direction = direction;
    }
    // No downloadModelIfNeeded call: inference must work in airplane mode.
    [self->_translator translateText:text completion:^(NSString *translated, NSError *error) {
      dispatch_async(self->_worker, ^{
        self->_busy = NO;
        if (self->_invalidated || error) { self->_translator = nil; self->_direction = nil; reject(@"modelError", @"Translation failed", nil); }
        else if (!translated.length || translated.length > 8000) reject(@"invalidResponse", @"Invalid translation output", nil);
        else resolve(translated);
      });
    }];
  });
}
- (void)close:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  dispatch_async(_worker, ^{
    if (self->_busy) { reject(@"busy", @"Translation is busy", nil); return; }
    self->_translator = nil; self->_direction = nil;
    resolve(nil);
  });
}
- (void)invalidate {
  dispatch_async(_worker, ^{
    self->_invalidated = YES;
    // Enqueue after init's main-queue registration to avoid leaving observers
    // behind if React invalidates the module before that registration runs.
    dispatch_async(dispatch_get_main_queue(), ^{
      if (self->_activeObserver) [NSNotificationCenter.defaultCenter removeObserver:self->_activeObserver];
      if (self->_inactiveObserver) [NSNotificationCenter.defaultCenter removeObserver:self->_inactiveObserver];
      self->_activeObserver = nil; self->_inactiveObserver = nil;
      self.foreground = NO;
    });
    if (!self->_busy) { self->_translator = nil; self->_direction = nil; }
    if (self->_managing && self->_downloadReject) [self endDownload:NO];
  });
}
@end
