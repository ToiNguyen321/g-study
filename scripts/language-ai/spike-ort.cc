// Isolated QA executable. Links the existing ORT XCFramework, never modifies it.
// stdin: one space-separated token-ID sequence per line. stdout: one JSON record
// per sequence. CPU-only, no model/network download, no user content in logs.
#include <onnxruntime_cxx_api.h>
#include <chrono>
#include <cmath>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include <sys/resource.h>

int main(int argc, char** argv) {
  if (argc != 2 && argc != 3) return 2;
  const bool grammar = argc == 3 && std::string(argv[2]) == "grammar";
  const bool nli = argc == 3 && std::string(argv[2]) == "nli";
  try {
    const auto start = std::chrono::steady_clock::now();
    Ort::Env env(ORT_LOGGING_LEVEL_ERROR, "t28-qa");
    Ort::SessionOptions options;
    options.SetIntraOpNumThreads(2);
    options.SetInterOpNumThreads(1);
    options.SetExecutionMode(ExecutionMode::ORT_SEQUENTIAL);
    Ort::Session session(env, argv[1], options);
    const auto elapsed = [](auto since) {
      return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - since).count();
    };
    Ort::AllocatorWithDefaultOptions allocator;
    std::vector<std::string> inputNames;
    for (size_t i = 0; i < session.GetInputCount(); ++i)
      inputNames.emplace_back(session.GetInputNameAllocated(i, allocator).get());
    const std::string outputName = session.GetOutputNameAllocated(0, allocator).get();
    std::cerr << "{\"runtime\":\"" << OrtGetApiBase()->GetVersionString()
      << "\",\"loadMs\":" << elapsed(start) << ",\"inputCount\":" << inputNames.size() << "}\n";
    auto memory = Ort::MemoryInfo::CreateCpu(OrtArenaAllocator, OrtMemTypeDefault);
    std::string line;
    while (std::getline(std::cin, line)) {
      std::istringstream stream(line);
      std::vector<int64_t> ids;
      int64_t id;
      while (stream >> id) { if (id < 0 || id >= 30522) return 3; ids.push_back(id); }
      if (ids.size() < 2 || ids.size() > (nli ? 256 : 128)) return 3;
      const int64_t shape[] = {1, static_cast<int64_t>(ids.size())};
      std::vector<int64_t> mask(ids.size(), 1), segments(ids.size(), 0);
      if (nli) {
        const auto separator = line.find('|');
        if (separator == std::string::npos) return 9;
        std::istringstream types(line.substr(separator + 1));
        size_t i = 0;
        while (types >> id) {
          if (i >= segments.size() || (id != 0 && id != 1)) return 9;
          segments[i++] = id;
        }
        if (i != segments.size()) return 9;
      }
      std::vector<Ort::Value> values;
      std::vector<const char*> names;
      for (const auto& name : inputNames) {
        auto* data = name == "input_ids" ? &ids : name == "attention_mask" ? &mask : name == "token_type_ids" ? &segments : nullptr;
        if (!data) return 4;
        values.push_back(Ort::Value::CreateTensor<int64_t>(memory, data->data(), data->size(), shape, 2));
        names.push_back(name.c_str());
      }
      const char* outNames[] = {outputName.c_str()};
      const auto begun = std::chrono::steady_clock::now();
      auto outputs = session.Run(Ort::RunOptions{nullptr}, names.data(), values.data(), values.size(), outNames, 1);
      auto info = outputs[0].GetTensorTypeAndShapeInfo();
      const auto dims = info.GetShape();
      if (nli) {
        if (info.GetElementType() != ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT || dims.size() != 2 || dims[0] != 1 || dims[1] != 3) return 10;
        const float* logits = outputs[0].GetTensorData<float>();
        struct rusage usage;
        getrusage(RUSAGE_SELF, &usage);
        std::cout << "{\"ms\":" << elapsed(begun) << ",\"hostMaxRssBytes\":" << usage.ru_maxrss << ",\"classLogits\":[";
        for (int i = 0; i < 3; ++i) {
          if (!std::isfinite(logits[i])) return 11;
          std::cout << (i ? "," : "") << logits[i];
        }
        std::cout << "]}\n";
        continue;
      }
      if (grammar) {
        if (info.GetElementType() != ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT || dims.size() != 3 || dims[0] != 1 || dims[1] != shape[1] || dims[2] != 1) return 7;
        const float* logits = outputs[0].GetTensorData<float>();
        struct rusage usage;
        getrusage(RUSAGE_SELF, &usage);
        std::cout << "{\"ms\":" << elapsed(begun) << ",\"hostMaxRssBytes\":" << usage.ru_maxrss << ",\"tokenLogits\":[";
        for (size_t i = 0; i < ids.size(); ++i) {
          if (!std::isfinite(logits[i])) return 8;
          std::cout << (i ? "," : "") << logits[i];
        }
        std::cout << "]}\n";
        continue;
      }
      if (info.GetElementType() != ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT || dims.size() != 3 || dims[0] != 1 || dims[1] != shape[1] || dims[2] != 384) return 5;
      const float* data = outputs[0].GetTensorData<float>();
      std::vector<double> embedding(384, 0);
      for (size_t t = 0; t < ids.size(); ++t)
        for (int d = 0; d < 384; ++d) embedding[d] += data[t * 384 + d] / ids.size();
      double norm = 0;
      for (double value : embedding) norm += value * value;
      norm = std::sqrt(norm);
      if (!std::isfinite(norm) || norm < 1e-12) return 6;
      struct rusage usage;
      getrusage(RUSAGE_SELF, &usage);
      std::cout << "{\"ms\":" << elapsed(begun) << ",\"hostMaxRssBytes\":" << usage.ru_maxrss << ",\"embedding\":[";
      for (size_t i = 0; i < embedding.size(); ++i) std::cout << (i ? "," : "") << embedding[i] / norm;
      std::cout << "]}\n";
    }
    return 0;
  } catch (const Ort::Exception& e) {
    // ORT errors can include file paths: keep full diagnostics in local QA output only.
    std::cerr << "ORT spike failure code=" << e.GetOrtErrorCode() << "\n";
    return 1;
  }
}
