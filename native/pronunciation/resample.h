#pragma once
#include <vector>

namespace gstudy {
// Bounded deterministic anti-alias resampling for decoded Android PCM. It never
// truncates, clips, pads a missing recording, or normalizes loudness.
bool ResampleMono16k(const std::vector<float> &input, int rate, std::vector<float> *output);
}
