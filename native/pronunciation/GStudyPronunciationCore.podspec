Pod::Spec.new do |s|
  s.name = 'GStudyPronunciationCore'
  s.version = '0.1.0'
  s.summary = 'GStudy pinned local pronunciation worker'
  s.homepage = 'https://github.com/moglearn/pronunciada'
  s.author = 'GStudy'
  s.license = { :type => 'Apache-2.0 AND BSD-3-Clause', :file => 'upstream/LICENSE' }
  s.source = { :path => '.' }
  s.ios.deployment_target = '15.5'
  s.static_framework = true
  s.source_files = 'bindings/*.{h,cc}', 'bindings/ios/*.{h,mm}',
    'upstream/cpp/pronunciada/{csrc,c-api}/*.{h,cc}',
    'dependencies/fbank/kaldi-native-fbank/csrc/*.h',
    'dependencies/fbank/kaldi-native-fbank/csrc/{feature-fbank,feature-functions,feature-window,kaldi-math,mel-computations,online-feature,rfft}.cc',
    'dependencies/kissfft/*.{h,c}'
  s.public_header_files = 'bindings/acoustic-engine.h', 'bindings/ios/recording-decoder.h'
  s.header_mappings_dir = '.'
  s.dependency 'onnxruntime-c', '1.30.0'
  s.frameworks = 'Foundation', 'AVFoundation', 'Accelerate'
  s.libraries = 'c++'
  fft_symbols = %w[kiss_fft kiss_fft_alloc kiss_fft_cleanup kiss_fft_next_fast_size kiss_fft_stride kiss_fftr kiss_fftr_alloc kiss_fftri]
  definitions = ['$(inherited)', 'knf=gstudy_pronunciation_knf', 'PRONUNCIADA_USE_ACCELERATE=1', 'ACCELERATE_NEW_LAPACK'] +
    fft_symbols.map { |symbol| "#{symbol}=gstudy_pronunciation_#{symbol}" }
  s.pod_target_xcconfig = {
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++17',
    'GCC_PREPROCESSOR_DEFINITIONS' => definitions.join(' '),
    'OTHER_CPLUSPLUSFLAGS' => '$(inherited) -ffp-contract=off',
    'HEADER_SEARCH_PATHS' => '$(inherited) "${PODS_TARGET_SRCROOT}/bindings" "${PODS_TARGET_SRCROOT}/upstream/cpp" "${PODS_TARGET_SRCROOT}/dependencies/fbank" "${PODS_TARGET_SRCROOT}/dependencies/kissfft" "${PODS_ROOT}/Headers/Public/onnxruntime-c"'
  }
end
