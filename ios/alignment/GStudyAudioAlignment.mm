#import "GStudyAudioAlignment.h"
#import <CommonCrypto/CommonDigest.h>
#import <UIKit/UIKit.h>
#include <SherpaOnnxC/sherpa-onnx/c-api/c-api.h>
#include <cmath>

namespace {
NSString *Digest(NSData *data) {
  unsigned char digest[CC_SHA256_DIGEST_LENGTH];
  CC_SHA256(data.bytes, (CC_LONG)data.length, digest);
  NSMutableString *hex = [NSMutableString string];
  for (int i = 0; i < CC_SHA256_DIGEST_LENGTH; ++i) [hex appendFormat:@"%02x", digest[i]];
  return hex;
}
NSArray<NSString *> *Words(NSString *text) {
  static NSRegularExpression *regex;
  static dispatch_once_t once;
  dispatch_once(&once, ^{ regex = [NSRegularExpression regularExpressionWithPattern:@"[a-z0-9]+(?:'[a-z0-9]+)*" options:0 error:nil]; });
  NSString *normalized = [[text lowercaseString] stringByReplacingOccurrencesOfString:@"’" withString:@"'"];
  NSMutableArray *words = [NSMutableArray array];
  for (NSTextCheckingResult *match in [regex matchesInString:normalized options:0 range:NSMakeRange(0, normalized.length)]) [words addObject:[normalized substringWithRange:match.range]];
  return words;
}
BOOL Foreground() {
  __block BOOL active;
  dispatch_sync(dispatch_get_main_queue(), ^{ active = UIApplication.sharedApplication.applicationState == UIApplicationStateActive; });
  return active;
}
// Each request owns and releases its model. No engine or ~219 MiB inference heap survives idle.
struct AlignerLease {
  SherpaOnnxForcedAligner *aligner = nullptr;
  SherpaOnnxOfflineStream *stream = nullptr;
  const SherpaOnnxWave *wave = nullptr;
  const SherpaOnnxForcedAlignmentResult *result = nullptr;
  ~AlignerLease() {
    if (result) SherpaOnnxDestroyForcedAlignmentResult(result);
    if (stream) SherpaOnnxDestroyOfflineStream(stream);
    if (aligner) SherpaOnnxDestroyForcedAligner(aligner);
    if (wave) SherpaOnnxFreeWave(wave);
  }
};

NSString *Analyze(NSURL *url, NSString *checksum, NSString *json) {
  if (!url || json.length > 12000 || checksum.length != 64) return @"[]";
  NSNumber *size;
  [url getResourceValue:&size forKey:NSURLFileSizeKey error:nil];
  if (!size || size.unsignedLongLongValue > 3 * 1024 * 1024 || !size.unsignedLongLongValue) return @"[]";
  NSNumber *symlink;
  [url getResourceValue:&symlink forKey:NSURLIsSymbolicLinkKey error:nil];
  if (symlink.boolValue) return @"[]";
  NSData *data = [NSData dataWithContentsOfURL:url options:NSDataReadingMappedIfSafe error:nil];
  if (!data || ![Digest(data) isEqualToString:checksum]) return @"[]";
  id parsed = [NSJSONSerialization JSONObjectWithData:[json dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
  if (![parsed isKindOfClass:NSArray.class] || [parsed count] < 2 || [parsed count] > 32) return @"[]";
  NSMutableArray *texts = [NSMutableArray array];
  NSMutableSet *ids = [NSMutableSet set];
  for (id sentence in parsed) {
    if (![sentence isKindOfClass:NSDictionary.class] || ![sentence[@"text"] isKindOfClass:NSString.class] || ![sentence[@"id"] isKindOfClass:NSString.class] || ![sentence[@"id"] length] || [ids containsObject:sentence[@"id"]]) return @"[]";
    [ids addObject:sentence[@"id"]]; [texts addObject:sentence[@"text"]];
  }
  NSString *text = [texts componentsJoinedByString:@"\n"];
  if (text.length > 2048) return @"[]"; // Number expansion may be longer than the original bounded paragraph.
  NSArray<NSString *> *expected = Words(text);
  if (!expected.count || expected.count > 512) return @"[]";
  NSFileManager *fm = NSFileManager.defaultManager;
  NSURL *cache = [[fm URLsForDirectory:NSCachesDirectory inDomains:NSUserDomainMask].firstObject URLByAppendingPathComponent:@"gstudy-alignment-v1" isDirectory:YES];
  [fm createDirectoryAtURL:cache withIntermediateDirectories:YES attributes:nil error:nil];
  NSString *key = Digest([[NSString stringWithFormat:@"sherpa203-mfa300-v2|%@|%@", checksum, json] dataUsingEncoding:NSUTF8StringEncoding]);
  NSURL *cached = [cache URLByAppendingPathComponent:[key stringByAppendingPathExtension:@"json"]];
  NSData *old = [NSData dataWithContentsOfURL:cached];
  if (old.length > 0 && old.length <= 64000) {
    id words = [NSJSONSerialization JSONObjectWithData:old options:0 error:nil];
    if ([words isKindOfClass:NSArray.class] && [words count] == expected.count) return [[NSString alloc] initWithData:old encoding:NSUTF8StringEncoding];
  }
  if (!Foreground()) return @"[]"; // Cached playback never starts background inference.
  NSURL *bundleURL = [NSBundle.mainBundle URLForResource:@"GStudyAlignment" withExtension:@"bundle"];
  if (!bundleURL) return @"[]";
  NSBundle *bundle = [NSBundle bundleWithURL:bundleURL];
  NSString *dictionary = [NSString stringWithContentsOfFile:[bundle pathForResource:@"lexicon" ofType:@"txt"] encoding:NSUTF8StringEncoding error:nil];
  if (!dictionary) return @"[]";
  NSSet *needed = [NSSet setWithArray:expected];
  NSMutableSet *found = [NSMutableSet set];
  NSMutableString *subset = [NSMutableString string];
  [dictionary enumerateLinesUsingBlock:^(NSString *line, BOOL *stop) {
    if ([line containsString:@" || "]) {
      NSArray *phrase = Words([line componentsSeparatedByString:@" || "].firstObject);
      for (NSUInteger i = 0; phrase.count && i + phrase.count <= expected.count; i++) {
        if ([[expected subarrayWithRange:NSMakeRange(i, phrase.count)] isEqualToArray:phrase]) { [subset appendFormat:@"%@\n", line]; break; }
      }
    } else {
      NSString *word = [line componentsSeparatedByCharactersInSet:NSCharacterSet.whitespaceCharacterSet].firstObject;
      if ([needed containsObject:word]) { [found addObject:word]; [subset appendFormat:@"%@\n", line]; }
    }
  }];
  NSMutableSet *unknown = [needed mutableCopy]; [unknown minusSet:found];
  if (unknown.count) {
    NSRegularExpression *namePattern = [NSRegularExpression regularExpressionWithPattern:@"\\b[A-Z][A-Za-z']{1,63}\\b" options:0 error:nil];
    NSMutableSet *names = [NSMutableSet set];
    for (NSTextCheckingResult *match in [namePattern matchesInString:text options:0 range:NSMakeRange(0, text.length)]) [names addObject:[[text substringWithRange:match.range] lowercaseString]];
    NSUInteger occurrences = 0; for (NSString *word in expected) if ([unknown containsObject:word]) occurrences++;
    if (unknown.count > 3 || occurrences * 10 > expected.count || ![unknown isSubsetOfSet:names]) return @"[]";
    // MFA declares spn as its generic unknown-speech phone. Surrounding known words
    // anchor the sentence; this is explicitly approximate, not guessed pronunciation.
    for (NSString *word in unknown) [subset appendFormat:@"%@ spn\n", word];
  }
  if (!Foreground()) return @"[]";
  NSURL *temporary = [cache URLByAppendingPathComponent:[NSString stringWithFormat:@"%@.lexicon", NSUUID.UUID.UUIDString]];
  if (![subset writeToURL:temporary atomically:YES encoding:NSUTF8StringEncoding error:nil]) return @"[]";
  @try {
    AlignerLease lease;
    lease.wave = SherpaOnnxReadWave(url.path.UTF8String);
    if (!lease.wave || lease.wave->num_samples <= 0 || lease.wave->sample_rate != 24000) return @"[]";
    SherpaOnnxForcedAlignerConfig config = {};
    config.model_dir = bundle.bundlePath.UTF8String;
    config.lexicon = temporary.path.UTF8String;
    lease.aligner = SherpaOnnxCreateForcedAligner(&config);
    if (!lease.aligner || !Foreground()) return @"[]";
    lease.stream = SherpaOnnxForcedAlignerCreateStream(lease.aligner);
    if (!lease.stream) return @"[]";
    SherpaOnnxAcceptWaveformOffline(lease.stream, lease.wave->sample_rate, lease.wave->samples, lease.wave->num_samples);
    lease.result = SherpaOnnxForcedAlignerCompute(lease.aligner, lease.stream, text.UTF8String);
    if (!lease.result || !Foreground()) return @"[]";
    NSMutableArray *result = [NSMutableArray array];
    double previous = 0, duration = lease.wave->num_samples * 1000.0 / lease.wave->sample_rate;
    for (int i = 0; i < lease.result->num_tiers; ++i) {
      const auto &tier = lease.result->tiers[i];
      if (strcmp(tier.name, "words")) continue;
      for (int j = 0; j < tier.num_intervals; ++j) {
        const auto &interval = tier.intervals[j];
        if (!interval.text || !interval.text[0]) continue;
        NSString *word = [NSString stringWithUTF8String:interval.text];
        double start = std::round(interval.start * 1000.0), end = std::round(interval.end * 1000.0);
        if (result.count >= expected.count || ![word isEqualToString:expected[result.count]] || !std::isfinite(start) || !std::isfinite(end) || start < previous || end <= start || end > duration + 30) return @"[]";
        [result addObject:@{ @"text": word, @"startMs": @(start), @"endMs": @(end) }]; previous = end;
      }
    }
    if (result.count != expected.count) return @"[]";
    NSData *encoded = [NSJSONSerialization dataWithJSONObject:result options:0 error:nil];
    [encoded writeToURL:cached options:NSDataWritingAtomic error:nil];
    NSArray<NSURL *> *files = [fm contentsOfDirectoryAtURL:cache includingPropertiesForKeys:@[NSURLContentModificationDateKey] options:0 error:nil];
    if (files.count > 512) {
      NSArray *sorted = [files sortedArrayUsingComparator:^NSComparisonResult(NSURL *a, NSURL *b) {
        NSDate *da, *db; [a getResourceValue:&da forKey:NSURLContentModificationDateKey error:nil]; [b getResourceValue:&db forKey:NSURLContentModificationDateKey error:nil]; return [da compare:db];
      }];
      for (NSUInteger i = 0; i < sorted.count - 500; ++i) if (![[sorted[i] pathExtension] isEqualToString:@"lexicon"]) [fm removeItemAtURL:sorted[i] error:nil];
    }
    return [[NSString alloc] initWithData:encoded encoding:NSUTF8StringEncoding] ?: @"[]";
  } @finally { [fm removeItemAtURL:temporary error:nil]; }
}
}

@implementation GStudyAudioAlignment
+ (void)alignURL:(NSURL *)url checksum:(NSString *)checksum sentences:(NSString *)json completion:(void (^)(NSString *))completion {
  static dispatch_queue_t queue;
  static dispatch_once_t once;
  dispatch_once(&once, ^{ queue = dispatch_queue_create("gstudy.alignment", DISPATCH_QUEUE_SERIAL); });
  dispatch_async(queue, ^{ @autoreleasepool {
    @try {
      try { completion(Analyze(url, checksum, json)); }
      catch (...) { completion(@"[]"); }
    }
    @catch (NSException *exception) { completion(@"[]"); }
  } });
}
@end
