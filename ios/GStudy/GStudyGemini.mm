#import <CommonCrypto/CommonDigest.h>
#import <React/RCTInvalidating.h>
#import <ReactCodegen/GStudyGeminiSpec/GStudyGeminiSpec.h>
#if DEBUG
#import <Security/Security.h>

static const NSUInteger MaxResponseBytes = 64 * 1024;

static BOOL Matches(NSString *value, NSString *pattern)
{
  return [value rangeOfString:pattern options:NSRegularExpressionSearch].location != NSNotFound;
}

static BOOL ValidKey(NSString *key)
{
  return Matches(key, @"\\A[A-Za-z0-9._-]{16,512}\\z");
}

static NSDictionary *CredentialQuery(void)
{
  return @{
    (__bridge id)kSecClass : (__bridge id)kSecClassGenericPassword,
    (__bridge id)kSecAttrService : [NSBundle.mainBundle.bundleIdentifier stringByAppendingString:@".gemini"],
    (__bridge id)kSecAttrAccount : @"personal-api-key"
  };
}

static NSDictionary *ReadCredential(OSStatus *status)
{
  NSMutableDictionary *query = [CredentialQuery() mutableCopy];
  query[(__bridge id)kSecReturnData] = @YES;
  CFTypeRef result = nullptr;
  *status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &result);
  if (*status != errSecSuccess) {
    return nil;
  }
  NSData *data = CFBridgingRelease(result);
  id value = [NSJSONSerialization JSONObjectWithData:data options:0 error:nullptr];
  if (![value isKindOfClass:NSDictionary.class] ||
      ![value[@"id"] isKindOfClass:NSString.class] ||
      ![value[@"key"] isKindOfClass:NSString.class]) {
    *status = errSecDecode;
    return nil;
  }
  return value;
}

@interface GStudyGeminiExchange : NSObject <NSURLSessionDataDelegate>
@property(nonatomic, strong) NSMutableData *data;
@property(nonatomic, strong) NSURLSessionDataTask *task;
@property(nonatomic, copy) NSString *failure;
@property(nonatomic, assign) NSInteger status;
@property(nonatomic, assign) NSUInteger limit;
@property(nonatomic, copy) void (^completion)(NSInteger, NSData *, NSString *);
@end

@implementation GStudyGeminiExchange
- (void)URLSession:(NSURLSession *)session
              task:(NSURLSessionTask *)task
willPerformHTTPRedirection:(NSHTTPURLResponse *)response
        newRequest:(NSURLRequest *)request
 completionHandler:(void (^)(NSURLRequest *))completionHandler
{
  completionHandler(nil);
}

- (void)URLSession:(NSURLSession *)session
          dataTask:(NSURLSessionDataTask *)task
didReceiveResponse:(NSURLResponse *)response
 completionHandler:(void (^)(NSURLSessionResponseDisposition))completionHandler
{
  if (![response isKindOfClass:NSHTTPURLResponse.class]) {
    self.failure = @"invalidResponse";
    completionHandler(NSURLSessionResponseCancel);
    return;
  }
  self.status = ((NSHTTPURLResponse *)response).statusCode;
  if (response.expectedContentLength > (int64_t)self.limit) {
    if (self.status == 200) {
      self.failure = @"payloadTooLarge";
    }
    completionHandler(NSURLSessionResponseCancel);
    return;
  }
  completionHandler(NSURLSessionResponseAllow);
}

- (void)URLSession:(NSURLSession *)session
          dataTask:(NSURLSessionDataTask *)task
    didReceiveData:(NSData *)data
{
  if (data.length > self.limit - self.data.length) {
    self.failure = @"payloadTooLarge";
    [task cancel];
    return;
  }
  [self.data appendData:data];
}

- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error
{
  NSString *failure = self.failure;
  if (!failure && error && (self.status == 0 || self.status == 200)) {
    switch (error.code) {
      case NSURLErrorTimedOut: failure = @"timeout"; break;
      case NSURLErrorCancelled: failure = @"cancelled"; break;
      case NSURLErrorNotConnectedToInternet:
      case NSURLErrorCannotFindHost: failure = @"offline"; break;
      default: failure = @"unavailable"; break;
    }
  }
  self.completion(self.status, self.data, failure);
  self.completion = nil;
  self.task = nil;
  [session finishTasksAndInvalidate];
}
@end

#endif

@interface GStudyGemini : NSObject <NativeGStudyGeminiSpec, RCTInvalidating>
@end

@implementation GStudyGemini {
#if DEBUG
  NSMutableDictionary<NSString *, GStudyGeminiExchange *> *_calls;
#endif
}

RCT_EXPORT_MODULE(GStudyGemini)

#if DEBUG
- (instancetype)init
{
  self = [super init];
  if (self) {
    _calls = [NSMutableDictionary new];
  }
  return self;
}

#endif

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeGStudyGeminiSpecJSI>(params);
}

#if DEBUG
- (void)configurationId:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  OSStatus status;
  NSDictionary *credential = ReadCredential(&status);
  if (status != errSecSuccess && status != errSecItemNotFound) {
    reject(@"storage", @"Credential storage unavailable", nil);
    return;
  }
  resolve(credential[@"id"] ?: NSNull.null);
}

- (void)saveKey:(NSString *)key resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  if (!ValidKey(key)) {
    reject(@"invalidInput", @"Invalid credential format", nil);
    return;
  }
  NSString *identifier = NSUUID.UUID.UUIDString;
  NSData *data = [NSJSONSerialization dataWithJSONObject:@{@"id" : identifier, @"key" : key}
                                                  options:0 error:nullptr];
  NSDictionary *query = CredentialQuery();
  OSStatus status;
  @synchronized (self) {
    status = SecItemUpdate((__bridge CFDictionaryRef)query,
                           (__bridge CFDictionaryRef)@{(__bridge id)kSecValueData : data});
    if (status == errSecItemNotFound) {
      NSMutableDictionary *attributes = [query mutableCopy];
      attributes[(__bridge id)kSecValueData] = data;
      attributes[(__bridge id)kSecAttrAccessible] = (__bridge id)kSecAttrAccessibleWhenUnlockedThisDeviceOnly;
      status = SecItemAdd((__bridge CFDictionaryRef)attributes, nullptr);
    }
  }
  if (status == errSecSuccess) {
    resolve(identifier);
  } else {
    reject(@"storage", @"Credential storage unavailable", nil);
  }
}

- (void)removeKey:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  OSStatus status;
  @synchronized (self) {
    status = SecItemDelete((__bridge CFDictionaryRef)CredentialQuery());
  }
  if (status == errSecSuccess || status == errSecItemNotFound) {
    resolve(nil);
  } else {
    reject(@"storage", @"Credential storage unavailable", nil);
  }
}

#else
// The Release module retains only the local hash used by existing audio cache keys.
- (void)configurationId:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  reject(@"unavailable", @"Gemini is unavailable in this build", nil);
}

- (void)saveKey:(NSString *)key resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  reject(@"unavailable", @"Gemini is unavailable in this build", nil);
}

- (void)removeKey:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  reject(@"unavailable", @"Gemini is unavailable in this build", nil);
}
#endif

- (void)digest:(NSString *)input resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  NSData *data = [input dataUsingEncoding:NSUTF8StringEncoding];
  unsigned char bytes[CC_SHA256_DIGEST_LENGTH];
  CC_SHA256(data.bytes, (CC_LONG)data.length, bytes);
  NSMutableString *hex = [NSMutableString stringWithCapacity:CC_SHA256_DIGEST_LENGTH * 2];
  for (NSUInteger i = 0; i < CC_SHA256_DIGEST_LENGTH; i++) {
    [hex appendFormat:@"%02x", (unsigned int)bytes[i]];
  }
  resolve(hex);
}

- (void)request:(NSString *)requestId
          model:(NSString *)model
           body:(NSString *)body
configurationId:(NSString *)configurationId
   candidateKey:(NSString *)candidateKey
        resolve:(RCTPromiseResolveBlock)resolve
         reject:(RCTPromiseRejectBlock)reject
{
#if DEBUG
  NSData *payload = [body dataUsingEncoding:NSUTF8StringEncoding];
  BOOL speaking = candidateKey.length == 0 && [body containsString:@"\"inlineData\""];
  NSUInteger requestLimit = speaking ? 3 * 1024 * 1024 + MaxResponseBytes : MaxResponseBytes;
  if (!Matches(model, @"\\A[a-zA-Z0-9._-]{1,100}\\z") || payload.length > requestLimit) {
    reject(@"invalidInput", @"Invalid Gemini request", nil);
    return;
  }
  NSString *key = candidateKey;
  if (key.length == 0) {
    OSStatus status;
    NSDictionary *credential = ReadCredential(&status);
    if (status != errSecSuccess && status != errSecItemNotFound) {
      reject(@"storage", @"Credential storage unavailable", nil);
      return;
    }
    key = [configurationId isEqualToString:credential[@"id"]] ? credential[@"key"] : nil;
  }
  if (!key || !ValidKey(key)) {
    reject(@"notConfigured", @"Gemini is not configured", nil);
    return;
  }

  NSURL *url = [NSURL URLWithString:[NSString stringWithFormat:
      @"https://generativelanguage.googleapis.com/v1beta/models/%@:generateContent", model]];
  NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:url];
  request.HTTPMethod = @"POST";
  request.HTTPBody = payload;
  [request setValue:key forHTTPHeaderField:@"x-goog-api-key"];
  [request setValue:@"application/json" forHTTPHeaderField:@"Content-Type"];

  NSURLSessionConfiguration *configuration = NSURLSessionConfiguration.ephemeralSessionConfiguration;
  configuration.HTTPShouldSetCookies = NO;
  configuration.HTTPCookieStorage = nil;
  configuration.URLCredentialStorage = nil;
  BOOL speech = [model isEqualToString:@"gemini-3.8-flash-lite-tts"] && candidateKey.length == 0;
  configuration.timeoutIntervalForRequest = (speech || speaking) ? 45 : 20;
  configuration.timeoutIntervalForResource = (speech || speaking) ? 45 : 20;
  GStudyGeminiExchange *exchange = [GStudyGeminiExchange new];
  exchange.limit = speech ? 4 * 1024 * 1024 + MaxResponseBytes : MaxResponseBytes;
  exchange.data = [NSMutableData new];
  __weak GStudyGemini *weakSelf = self;
  exchange.completion = ^(NSInteger status, NSData *data, NSString *failure) {
    GStudyGemini *module = weakSelf;
    if (module) {
      @synchronized (module) {
        [module->_calls removeObjectForKey:requestId];
      }
    }
    if (failure) {
      reject(failure, @"Gemini request failed", nil);
      return;
    }
    NSString *bodyText = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    if (!bodyText) {
      reject(@"invalidResponse", @"Invalid Gemini response", nil);
      return;
    }
    NSData *encoded = [NSJSONSerialization dataWithJSONObject:@{@"status" : @(status), @"body" : bodyText}
                                                       options:0 error:nullptr];
    resolve([[NSString alloc] initWithData:encoded encoding:NSUTF8StringEncoding]);
  };

  @synchronized (self) {
    if (_calls[requestId]) {
      reject(@"invalidInput", @"Duplicate Gemini request", nil);
      return;
    }
    NSURLSession *session = [NSURLSession sessionWithConfiguration:configuration delegate:exchange delegateQueue:nil];
    exchange.task = [session dataTaskWithRequest:request];
    _calls[requestId] = exchange;
    [exchange.task resume];
  }
#else
  reject(@"unavailable", @"Gemini is unavailable in this build", nil);
#endif
}

- (void)cancel:(NSString *)requestId
{
#if DEBUG
  @synchronized (self) {
    [_calls[requestId].task cancel];
  }
#endif
}

- (void)invalidate
{
#if DEBUG
  @synchronized (self) {
    for (GStudyGeminiExchange *exchange in _calls.allValues) {
      [exchange.task cancel];
    }
    [_calls removeAllObjects];
  }
#endif
}
@end
