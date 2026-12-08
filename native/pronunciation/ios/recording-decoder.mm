#import "recording-decoder.h"
#import <AVFoundation/AVFoundation.h>
#import <CommonCrypto/CommonDigest.h>
#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <sys/stat.h>
#include <utility>

namespace gstudy {
bool DecodeVerifiedRecording(NSString *fileId, NSUInteger bytes, NSString *checksum,
                             int64_t expectedDurationMs, DecodedRecording *output) {
  if (!output || ![[NSUUID alloc] initWithUUIDString:fileId] ||
      ![fileId isEqualToString:fileId.lowercaseString] || !bytes || bytes > 2 * 1024 * 1024 ||
      expectedDurationMs <= 0 || expectedDurationMs > 30000 || checksum.length != 64 ||
      [checksum rangeOfString:@"\\A[a-f0-9]{64}\\z" options:NSRegularExpressionSearch].location == NSNotFound) return false;
  // Canonicalize the trusted system root before appending owned entries. iOS/macOS
  // may expose this root through /var or /tmp aliases; leaf symlinks remain forbidden.
  NSURL *support = [[NSFileManager.defaultManager URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject URLByResolvingSymlinksInPath];
  NSURL *folder = [support URLByAppendingPathComponent:@"recordings" isDirectory:YES];
  NSURL *url = [folder URLByAppendingPathComponent:[fileId stringByAppendingPathExtension:@"m4a"]];
  struct stat directory = {}, before = {}, after = {};
  if (lstat(folder.path.fileSystemRepresentation, &directory) || !S_ISDIR(directory.st_mode) ||
      lstat(url.path.fileSystemRepresentation, &before) || !S_ISREG(before.st_mode) || before.st_size != (off_t)bytes ||
      ![url.path isEqualToString:url.path.stringByResolvingSymlinksInPath]) return false;
  NSData *data = [NSData dataWithContentsOfURL:url options:0 error:nil];
  if (data.length != bytes) return false;
  unsigned char hash[CC_SHA256_DIGEST_LENGTH];
  CC_SHA256(data.bytes, (CC_LONG)data.length, hash);
  NSMutableString *hex = [NSMutableString stringWithCapacity:64];
  for (unsigned char value : hash) [hex appendFormat:@"%02x", value];
  if (![hex isEqualToString:checksum]) return false;
  NSError *error = nil;
  AVAudioFile *file = [[AVAudioFile alloc] initForReading:url error:&error];
  AVAudioFormat *input = file.processingFormat;
  if (!file || error || file.fileFormat.streamDescription->mFormatID != kAudioFormatMPEG4AAC ||
      input.sampleRate < 8000 || input.sampleRate > 192000 || input.channelCount < 1 || input.channelCount > 2 ||
      file.length <= 0 || (double)file.length / input.sampleRate > 30.0) return false;
  AVAudioFormat *format = [[AVAudioFormat alloc] initWithCommonFormat:AVAudioPCMFormatFloat32 sampleRate:16000 channels:1 interleaved:NO];
  AVAudioConverter *converter = [[AVAudioConverter alloc] initFromFormat:input toFormat:format];
  AVAudioPCMBuffer *incoming = [[AVAudioPCMBuffer alloc] initWithPCMFormat:input frameCapacity:4096];
  AVAudioPCMBuffer *outgoing = [[AVAudioPCMBuffer alloc] initWithPCMFormat:format frameCapacity:4096];
  if (!converter || !incoming || !outgoing) return false;
  __block BOOL readFailed = NO;
  std::vector<float> pcm;
  pcm.reserve(480000);
  BOOL ended = NO;
  // Bound conversion calls as well as output samples; malformed decoders cannot
  // spin indefinitely or silently return a truncated long recording.
  for (NSUInteger iteration = 0; iteration < 2048 && !ended; iteration++) {
    outgoing.frameLength = 0;
    AVAudioConverterOutputStatus result = [converter convertToBuffer:outgoing error:&error withInputFromBlock:^AVAudioBuffer *(AVAudioPacketCount packets, AVAudioConverterInputStatus *status) {
      // AVAudioFile can return NO without NSError when asked to read past AAC EOF.
      // Signal EOF explicitly so AVAudioConverter can drain its remaining samples.
      if (file.framePosition >= file.length) { *status = AVAudioConverterInputStatus_EndOfStream; return nil; }
      NSError *readError = nil;
      incoming.frameLength = 0;
      BOOL ok = [file readIntoBuffer:incoming frameCount:std::min<AVAudioFrameCount>(packets, 4096) error:&readError];
      if (!readError && !incoming.frameLength && file.framePosition >= file.length) {
        *status = AVAudioConverterInputStatus_EndOfStream; return nil;
      }
      if (!ok || readError || !incoming.frameLength) { readFailed = YES; *status = AVAudioConverterInputStatus_NoDataNow; return nil; }
      *status = AVAudioConverterInputStatus_HaveData; return incoming;
    }];
    if (readFailed || error || result == AVAudioConverterOutputStatus_Error || pcm.size() + outgoing.frameLength > 480000) return false;
    const float *samples = outgoing.floatChannelData[0];
    for (AVAudioFrameCount index = 0; index < outgoing.frameLength; index++) {
      if (!std::isfinite(samples[index]) || samples[index] < -1 || samples[index] > 1) return false;
      pcm.push_back(samples[index]);
    }
    ended = result == AVAudioConverterOutputStatus_EndOfStream;
    if (!outgoing.frameLength && !ended) return false;
  }
  int64_t duration = std::llround(pcm.size() * 1000.0 / 16000);
  if (!ended || pcm.empty() || std::llabs(duration - expectedDurationMs) > 250 ||
      lstat(url.path.fileSystemRepresentation, &after) || before.st_ino != after.st_ino || before.st_dev != after.st_dev ||
      before.st_size != after.st_size || before.st_mtimespec.tv_sec != after.st_mtimespec.tv_sec ||
      before.st_mtimespec.tv_nsec != after.st_mtimespec.tv_nsec) return false;
  output->samples = std::move(pcm); output->durationMs = duration;
  return true;
}
}
