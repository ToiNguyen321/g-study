Pod::Spec.new do |spec|
  spec.name = 'onnxruntime-c'
  spec.version = '1.30.0'
  spec.summary = 'ONNX Runtime C/C++ for iOS'
  spec.homepage = 'https://github.com/microsoft/onnxruntime'
  spec.author = 'Microsoft'
  spec.license = { :type => 'MIT', :file => 'LICENSE' }

  # Microsoft's CocoaPods archive host fails TLS hostname verification. The
  # official NuGet ZIP contains the same runtime version with iOS device and simulator slices.
  spec.source = {
    :http => "https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/#{spec.version}/microsoft.ml.onnxruntime.#{spec.version}.nupkg",
    :type => 'zip',
    :sha256 => '30df119bd9164eaa187666d93147448fdd4a9a1a3caf83f1505daf7af2d1c5d2'
  }

  spec.ios.deployment_target = '15.1'
  spec.static_framework = true
  spec.vendored_frameworks = 'onnxruntime.xcframework'
  spec.public_header_files = 'Headers/*.h'
  spec.source_files = 'Headers/*.h'
  spec.frameworks = 'CoreFoundation', 'Foundation', 'Network', 'Security', 'SystemConfiguration', 'UIKit'
  spec.weak_frameworks = 'CoreML'
  spec.libraries = 'c++'

  # Export the plain header paths that onnxruntime-react-native includes.
  # Use the framework headers because NuGet's generic headers omit CoreML.
  spec.prepare_command = <<~SH
    unzip -oq runtimes/ios/native/onnxruntime.xcframework.zip
    mkdir -p Headers
    cp onnxruntime.xcframework/ios-arm64/onnxruntime.framework/Headers/*.h Headers/
  SH
end
