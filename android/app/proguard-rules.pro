# App-owned JNI names and SDK reflection boundaries used by Release builds.
# Keep these narrow: blanket package keeps would disable useful R8 optimization.
# JNI looks up sherpa API classes by their stable names.
-keep class com.k2fsa.sherpa.onnx.** { *; }
# JNI names are intentionally stable across Release shrinking.
-keep class com.gstudy.PronunciationNativeCore { *; }

# ML Kit discovers these registrars through manifest strings and reflection.
# Its consumer rule keeps the class names but R8 full mode removes the no-arg
# constructors; the component registry then cannot provide RemoteModelManager.
-keep class com.google.mlkit.common.internal.CommonComponentRegistrar {
    public <init>();
}
-keep class com.google.mlkit.nl.translate.NaturalLanguageTranslateRegistrar {
    public <init>();
}
