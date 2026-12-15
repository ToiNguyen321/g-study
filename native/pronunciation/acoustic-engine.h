#pragma once
#include <memory>
#include <string>
#include <vector>

namespace gstudy {
struct AcousticResult {
  enum class Code { ok, unavailable, invalidAudio, invalidTarget, engineError };
  Code code;
  std::string json;
};

// Native-only worker boundary. The platform adapter must resolve/checksum the
// recording and decode AAC/M4A to mono 16kHz before calling score. Never expose
// these paths or PCM over React Native. One instance belongs to one serial worker.
class AcousticEngine {
 public:
  // Read from the compiled worker, even before a model has been opened.
  static const char *revision() noexcept;
  AcousticEngine();
  ~AcousticEngine();
  AcousticEngine(const AcousticEngine &) = delete;
  AcousticEngine &operator=(const AcousticEngine &) = delete;
  bool open(const std::string &verifiedModel, const std::string &verifiedBundle);
  void close();
  AcousticResult score(const std::vector<float> &mono16k, const std::string &targetJson);
 private:
  struct Impl;
  std::unique_ptr<Impl> impl_;
};
}  // namespace gstudy
