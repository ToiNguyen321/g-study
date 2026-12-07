#pragma once
#include <cstdio>

// Upstream errors can contain private paths and target text. Its C API still
// returns failure; production diagnostics must use stable application codes.
inline int GStudyDiscardPrivateLog(std::FILE *, const char *, ...) noexcept {
  return 0;
}
