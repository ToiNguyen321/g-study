Pod::Spec.new do |s|
  s.name = 'GStudyAlignment'
  s.version = '1.0.0'
  s.summary = 'GStudy local sentence alignment bridge'
  s.homepage = 'https://github.com/k2-fsa/sherpa-onnx'
  s.author = 'GStudy'
  s.license = { :type => 'Proprietary' }
  s.source = { :path => '.' }
  s.ios.deployment_target = '15.1'
  s.source_files = 'bridge/*.{h,mm}'
  s.public_header_files = 'bridge/*.h'
  s.vendored_frameworks = 'ios/SherpaOnnxC.xcframework'
  s.resource_bundles = { 'GStudyAlignment' => ['assets/gstudy-alignment/*'] }
  s.frameworks = 'Foundation', 'UIKit'
  s.libraries = 'c++'
  s.pod_target_xcconfig = { 'CLANG_CXX_LANGUAGE_STANDARD' => 'c++17' }
end
