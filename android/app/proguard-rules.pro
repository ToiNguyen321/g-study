# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:
# JNI looks up sherpa API classes by their stable names.
-keep class com.k2fsa.sherpa.onnx.** { *; }
# JNI names are intentionally stable across Release shrinking.
-keep class com.gstudy.PronunciationNativeCore { *; }
