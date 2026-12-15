// Artifact QA only. Executes the app's actual C++ worker against local, licensed
// fixtures; no model download, Python runtime or QA media enters the release pack.
#include "acoustic-engine.h"
#include <onnxruntime_c_api.h>
#include <fstream>
#include <iostream>
#include <iterator>
#include <vector>

int main(int argc, char **argv) {
  if (argc == 2 && std::string(argv[1]) == "--version") {
    std::cout << gstudy::AcousticEngine::revision() << '\n';
    return 0;
  }
  if (argc != 5) return 2;
  std::ifstream audio(argv[3], std::ios::binary | std::ios::ate);
  const auto length = audio.tellg();
  if (!audio || length <= 0 || length > 30 * 16000 * 4 || length % 4) return 3;
  audio.seekg(0);
  std::vector<float> pcm(static_cast<size_t>(length) / 4);
  if (!audio.read(reinterpret_cast<char *>(pcm.data()), length)) return 3;
  std::ifstream targetFile(argv[4]);
  if (!targetFile) return 4;
  const std::string target((std::istreambuf_iterator<char>(targetFile)), {});
  gstudy::AcousticEngine engine;
  if (!engine.open(argv[1], argv[2])) return 5;
#if defined(__ANDROID__)
  const char *host = "Android-arm64-emulator";
#else
  const char *host = "Mac-Catalyst-arm64";
#endif
  std::cerr << "{\"runtime\":\"" << OrtGetApiBase()->GetVersionString()
            << "\",\"host\":\"" << host << "\"}\n";
  const auto result = engine.score(pcm, target);
  engine.close();
  if (result.code != gstudy::AcousticResult::Code::ok) {
    std::cerr << "{\"workerCode\":" << static_cast<int>(result.code) << "}\n";
    return 6;
  }
  std::cout << result.json << '\n';
  return 0;
}
