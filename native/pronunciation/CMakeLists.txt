cmake_minimum_required(VERSION 3.22)
project(gstudy_pronunciation LANGUAGES C CXX)

# The parent must supply the application's existing ORT and local feature
# extractor. No FetchContent/network fallback or second ORT is permitted here.
if(NOT TARGET onnxruntime)
  message(FATAL_ERROR "Provide the application's existing ORT target")
endif()
include("${CMAKE_CURRENT_LIST_DIR}/dependencies.cmake")
if(NOT EXISTS "${GSTUDY_PRONUNCIADA_SOURCE}/cpp/pronunciada/c-api/c-api.cc")
  message(FATAL_ERROR "Prepare the pinned Pronunciada source before configuring")
endif()
file(GLOB core CONFIGURE_DEPENDS "${GSTUDY_PRONUNCIADA_SOURCE}/cpp/pronunciada/csrc/*.cc")
add_library(gstudy-pronunciation STATIC ${core}
  "${GSTUDY_PRONUNCIADA_SOURCE}/cpp/pronunciada/c-api/c-api.cc"
  acoustic-engine.cc resample.cc)
target_compile_features(gstudy-pronunciation PUBLIC cxx_std_17)
target_compile_options(gstudy-pronunciation PRIVATE -ffp-contract=off)
target_include_directories(gstudy-pronunciation PUBLIC "${CMAKE_CURRENT_LIST_DIR}"
  PRIVATE "${GSTUDY_PRONUNCIADA_SOURCE}/cpp")
target_link_libraries(gstudy-pronunciation PUBLIC onnxruntime gstudy-pronunciation-fbank)
set_target_properties(gstudy-pronunciation PROPERTIES POSITION_INDEPENDENT_CODE ON)
if(APPLE)
  target_compile_definitions(gstudy-pronunciation PRIVATE PRONUNCIADA_USE_ACCELERATE=1 ACCELERATE_NEW_LAPACK)
  target_link_libraries(gstudy-pronunciation PUBLIC "-framework Accelerate")
endif()
