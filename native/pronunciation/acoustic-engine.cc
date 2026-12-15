#include "acoustic-engine.h"
#include "pronunciada/c-api/c-api.h"
#include <cmath>
#include <cstring>

// A checkout may still contain generated sources from an earlier branch.
#ifndef GSTUDY_PRONUNCIADA_REVISION
#error "Regenerate vendor/pronunciation/upstream with prepare-source.py"
#endif

namespace gstudy {
const char *AcousticEngine::revision() noexcept {
  return GSTUDY_PRONUNCIADA_REVISION;
}

struct AcousticEngine::Impl { const PronunciadaScorer *scorer = nullptr; };
AcousticEngine::AcousticEngine() : impl_(std::make_unique<Impl>()) {}
AcousticEngine::~AcousticEngine() { close(); }
void AcousticEngine::close() {
  if (impl_->scorer) PronunciadaDestroyScorer(impl_->scorer);
  impl_->scorer = nullptr;
}
bool AcousticEngine::open(const std::string &model, const std::string &bundle) {
  close();
  PronunciadaScorerConfig config = {};
  config.model = model.c_str();
  config.bundle = bundle.c_str();
  config.provider = "cpu";
  config.num_threads = 1;
  config.debug = 0;
  // Keep upstream English default; do not synthesize a lead-in recording.
  config.lead_in = 0;
  impl_->scorer = PronunciadaCreateScorer(&config);
  return impl_->scorer != nullptr;
}
AcousticResult AcousticEngine::score(const std::vector<float> &pcm, const std::string &target) {
  if (!impl_->scorer) return {AcousticResult::Code::unavailable, {}};
  if (pcm.empty() || pcm.size() > 30 * 16000) return {AcousticResult::Code::invalidAudio, {}};
  bool nonzero = false;
  for (float sample : pcm) {
    if (!std::isfinite(sample) || sample < -1 || sample > 1) return {AcousticResult::Code::invalidAudio, {}};
    nonzero = nonzero || sample != 0;
  }
  if (!nonzero) return {AcousticResult::Code::invalidAudio, {}};
  if (target.empty() || target.size() > 128 * 1024 || target.find('\0') != std::string::npos)
    return {AcousticResult::Code::invalidTarget, {}};
  const auto *result = PronunciadaScore(impl_->scorer, pcm.data(), static_cast<int32_t>(pcm.size()), 16000, target.c_str(), 0.5f);
  if (!result) return {AcousticResult::Code::engineError, {}};
  // Copy only bounded JSON. Do not surface native error strings or raw tensors.
  std::unique_ptr<const PronunciadaResult, decltype(&PronunciadaDestroyResult)> owned(result, &PronunciadaDestroyResult);
  if ((result->error && result->error[0]) || !result->json) return {AcousticResult::Code::engineError, {}};
  const auto length = strnlen(result->json, 128 * 1024 + 1);
  if (length > 128 * 1024) return {AcousticResult::Code::engineError, {}};
  return {AcousticResult::Code::ok, std::string(result->json, length)};
}
}  // namespace gstudy
