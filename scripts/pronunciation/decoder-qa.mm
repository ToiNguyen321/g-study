// macOS regression for the actual iOS AVFoundation decoder, without a microphone.
// xcrun clang++ -std=c++17 -fobjc-arc scripts/pronunciation/decoder-qa.mm
//   -framework Foundation -framework AVFoundation -o /tmp/gstudy-decoder-qa
#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <CommonCrypto/CommonDigest.h>
#include <cmath>
#include <cstdio>

// Inject only the OS-owned Application Support location. The file verification,
// AAC decoding and resampling below are the same source compiled into the app.
static NSURL *fixtureSupport;
@interface GStudyDecoderFixtureFileManager : NSObject
+ (instancetype)defaultManager;
- (NSArray<NSURL *> *)URLsForDirectory:(NSSearchPathDirectory)directory inDomains:(NSSearchPathDomainMask)domain;
@end
@implementation GStudyDecoderFixtureFileManager
+ (instancetype)defaultManager { static auto *value = [GStudyDecoderFixtureFileManager new]; return value; }
- (NSArray<NSURL *> *)URLsForDirectory:(NSSearchPathDirectory)directory inDomains:(NSSearchPathDomainMask)domain { return @[fixtureSupport]; }
@end
#define NSFileManager GStudyDecoderFixtureFileManager
#include "../../native/pronunciation/ios/recording-decoder.mm"
#undef NSFileManager

static int failures = 0;
static void Check(const char *name, bool ok) { printf("%s %s\n", ok ? "PASS" : "FAIL", name); if (!ok) failures++; }
static NSString *Hash(NSData *bytes) {
  unsigned char digest[CC_SHA256_DIGEST_LENGTH]; CC_SHA256(bytes.bytes, (CC_LONG)bytes.length, digest);
  NSMutableString *result = [NSMutableString string]; for (unsigned char b : digest) [result appendFormat:@"%02x", b]; return result;
}
static bool Decode(NSString *id, NSUInteger bytes, NSString *hash, int64_t duration) {
  gstudy::DecodedRecording result;
  bool ok = gstudy::DecodeVerifiedRecording(id, bytes, hash, duration, &result);
  return ok && !result.samples.empty() && std::llabs(result.durationMs - duration) <= 250;
}
int main() { @autoreleasepool {
  NSFileManager *files = NSFileManager.defaultManager;
  NSString *root = [@"/private/tmp" stringByAppendingPathComponent:[@"gstudy-decoder-" stringByAppendingString:NSUUID.UUID.UUIDString]];
  NSString *support = [root stringByAppendingPathComponent:@"support"];
  NSString *recordings = [support stringByAppendingPathComponent:@"recordings"];
  [files createDirectoryAtPath:recordings withIntermediateDirectories:YES attributes:nil error:nil];
  for (NSNumber *rate in @[@44100, @48000]) {
    unsigned channels = rate.intValue == 44100 ? 1 : 2;
    NSString *id = NSUUID.UUID.UUIDString.lowercaseString;
    NSURL *url = [NSURL fileURLWithPath:[recordings stringByAppendingPathComponent:[id stringByAppendingPathExtension:@"m4a"]]];
    NSError *error = nil;
    AVAudioFile *writer = [[AVAudioFile alloc] initForWriting:url settings:@{
      AVFormatIDKey:@(kAudioFormatMPEG4AAC), AVSampleRateKey:rate, AVNumberOfChannelsKey:@(channels), AVEncoderBitRateKey:@64000
    } commonFormat:AVAudioPCMFormatFloat32 interleaved:NO error:&error];
    if (!writer || error) { Check("fixture encoder", false); continue; }
    AVAudioFrameCount count = rate.unsignedIntValue * 2;
    AVAudioPCMBuffer *buffer = [[AVAudioPCMBuffer alloc] initWithPCMFormat:writer.processingFormat frameCapacity:count]; buffer.frameLength = count;
    for (unsigned c = 0; c < channels; c++) for (unsigned i = 0; i < count; i++)
      buffer.floatChannelData[c][i] = 0.2f * std::sin(2 * 3.141592653589793 * 440 * i / rate.doubleValue);
    if (![writer writeFromBuffer:buffer error:&error] || error) { Check("fixture encoder write", false); continue; }
    writer = nil;
    NSData *data = [NSData dataWithContentsOfURL:url]; NSString *hash = Hash(data);
    AVAudioPlayer *player = [[AVAudioPlayer alloc] initWithContentsOfURL:url error:nil]; int64_t duration = std::llround(player.duration * 1000);
    for (NSString *base in @[support, [support stringByReplacingOccurrencesOfString:@"/private/tmp/" withString:@"/tmp/"]]) {
      fixtureSupport = [NSURL fileURLWithPath:base isDirectory:YES];
      Check(channels == 1 ? "44.1 kHz mono AAC including EOF/root alias" : "48 kHz stereo AAC including EOF/root alias", Decode(id, data.length, hash, duration));
    }
    Check("wrong hash rejected", !Decode(id, data.length, [@"0" stringByPaddingToLength:64 withString:@"0" startingAtIndex:0], duration));
    Check("wrong byte count rejected", !Decode(id, data.length - 1, hash, duration));
    Check("wrong duration rejected", !Decode(id, data.length, hash, duration + 1000));
    Check("overlong duration rejected", !Decode(id, data.length, hash, 30001));
    NSString *linkId = NSUUID.UUID.UUIDString.lowercaseString;
    NSString *link = [recordings stringByAppendingPathComponent:[linkId stringByAppendingPathExtension:@"m4a"]];
    [files createSymbolicLinkAtPath:link withDestinationPath:url.path error:nil];
    Check("recording leaf symlink rejected", !Decode(linkId, data.length, hash, duration));
    NSString *brokenId = NSUUID.UUID.UUIDString.lowercaseString;
    NSData *broken = [data subdataWithRange:NSMakeRange(0, 8)];
    [broken writeToFile:[recordings stringByAppendingPathComponent:[brokenId stringByAppendingPathExtension:@"m4a"]] atomically:YES];
    Check("truncated container rejected", !Decode(brokenId, broken.length, Hash(broken), duration));
    NSString *moved = [support stringByAppendingPathComponent:@"moved-recordings"];
    [files moveItemAtPath:recordings toPath:moved error:nil];
    [files createSymbolicLinkAtPath:recordings withDestinationPath:moved error:nil];
    Check("recordings directory symlink rejected", !Decode(id, data.length, hash, duration));
    [files removeItemAtPath:recordings error:nil];
    [files moveItemAtPath:moved toPath:recordings error:nil];
  }
  [files removeItemAtPath:root error:nil];
  return failures ? 1 : 0;
}}
