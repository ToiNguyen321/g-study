#pragma once
#import <Foundation/Foundation.h>
#include <vector>

namespace gstudy {
struct DecodedRecording { std::vector<float> samples; int64_t durationMs = 0; };
// Reads only an existing recordings/<UUID>.m4a from Application Support. It does
// not alter the audio session/player, create temporary PCM or accept a caller path.
bool DecodeVerifiedRecording(NSString *fileId, NSUInteger bytes, NSString *checksum,
                             int64_t expectedDurationMs, DecodedRecording *output);
}
