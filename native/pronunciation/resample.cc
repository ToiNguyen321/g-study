#include "resample.h"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <numeric>

namespace gstudy {
bool ResampleMono16k(const std::vector<float> &input, int rate, std::vector<float> *output) {
  if (!output || rate < 8000 || rate > 48000 || input.empty() || input.size() > static_cast<size_t>(rate) * 30) return false;
  for (float value : input) if (!std::isfinite(value) || value < -1 || value > 1) return false;
  if (rate == 16000) { *output = input; return true; }
  constexpr double pi = 3.14159265358979323846;
  constexpr int radius = 32;
  const int phases = 16000 / std::gcd(rate, 16000);
  const double cutoff = 0.95 * std::min(1.0, 16000.0 / rate);
  std::vector<std::vector<double>> kernels(phases, std::vector<double>(radius * 2));
  for (int phase = 0; phase < phases; phase++) {
    const double fraction = static_cast<double>(phase) / phases;
    double total = 0;
    for (int tap = -radius + 1; tap <= radius; tap++) {
      const double distance = tap - fraction;
      const double sinc = std::abs(distance) < 1e-12 ? cutoff : std::sin(pi * cutoff * distance) / (pi * distance);
      const double window = 0.5 + 0.5 * std::cos(pi * distance / radius);
      double value = sinc * window;
      kernels[phase][tap + radius - 1] = value; total += value;
    }
    if (!std::isfinite(total) || std::abs(total) < 1e-12) return false;
    for (double &value : kernels[phase]) value /= total;
  }
  const size_t count = (input.size() * 16000 + rate - 1) / rate;
  if (count > 480000) return false;
  std::vector<float> result(count);
  for (size_t index = 0; index < count; index++) {
    const int64_t numerator = static_cast<int64_t>(index) * rate;
    const int64_t base = numerator / 16000;
    const int phase = static_cast<int>((numerator % 16000) * phases / 16000);
    double value = 0;
    for (int tap = -radius + 1; tap <= radius; tap++) {
      const int64_t source = base + tap;
      if (source >= 0 && source < static_cast<int64_t>(input.size())) value += input[source] * kernels[phase][tap + radius - 1];
    }
    // Interpolation can overshoot full scale; refuse rather than clip the evidence.
    if (!std::isfinite(value) || value < -1 || value > 1) return false;
    result[index] = static_cast<float>(value);
  }
  *output = std::move(result); return true;
}
}
