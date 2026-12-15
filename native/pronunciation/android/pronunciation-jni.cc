#include <jni.h>
#include "acoustic-engine.h"
#include "resample.h"
#include <string>
#include <vector>

namespace {
void Fail(JNIEnv *env, const char *code) {
  if (!env->ExceptionCheck()) env->ThrowNew(env->FindClass("java/lang/IllegalStateException"), code);
}
}
extern "C" JNIEXPORT jstring JNICALL
Java_com_gstudy_PronunciationNativeCore_revision(JNIEnv *env, jobject) {
  return env->NewStringUTF(gstudy::AcousticEngine::revision());
}
extern "C" JNIEXPORT jboolean JNICALL
Java_com_gstudy_PronunciationNativeCore_validate(JNIEnv *env, jobject, jstring model, jstring bundle) {
  try {
    if (!model || !bundle) return JNI_FALSE;
    const char *model_chars = env->GetStringUTFChars(model, nullptr);
    if (!model_chars) return JNI_FALSE;
    std::string model_path(model_chars); env->ReleaseStringUTFChars(model, model_chars);
    const char *bundle_chars = env->GetStringUTFChars(bundle, nullptr);
    if (!bundle_chars) return JNI_FALSE;
    std::string bundle_path(bundle_chars); env->ReleaseStringUTFChars(bundle, bundle_chars);
    gstudy::AcousticEngine engine;
    return engine.open(model_path, bundle_path) ? JNI_TRUE : JNI_FALSE;
  } catch (...) { return JNI_FALSE; }
}
extern "C" JNIEXPORT jbyteArray JNICALL
Java_com_gstudy_PronunciationNativeCore_score(JNIEnv *env, jobject,
    jstring model, jstring bundle, jfloatArray samples, jint rate, jbyteArray target) {
  try {
    if (!model || !bundle || !samples || !target) { Fail(env, "invalidResult"); return nullptr; }
    const jsize count = env->GetArrayLength(samples), length = env->GetArrayLength(target);
    if (rate < 8000 || rate > 48000 || count <= 0 || count > rate * 30 || length <= 0 || length > 128 * 1024) {
      Fail(env, "insufficientAudio"); return nullptr;
    }
    std::vector<float> decoded(count), mono;
    env->GetFloatArrayRegion(samples, 0, count, decoded.data());
    std::string json(length, '\0');
    env->GetByteArrayRegion(target, 0, length, reinterpret_cast<jbyte *>(json.data()));
    if (env->ExceptionCheck()) return nullptr;
    if (!gstudy::ResampleMono16k(decoded, rate, &mono)) { Fail(env, "insufficientAudio"); return nullptr; }
    const char *model_chars = env->GetStringUTFChars(model, nullptr);
    if (!model_chars) return nullptr;
    std::string model_path(model_chars);
    env->ReleaseStringUTFChars(model, model_chars);
    const char *bundle_chars = env->GetStringUTFChars(bundle, nullptr);
    if (!bundle_chars) return nullptr;
    std::string bundle_path(bundle_chars);
    env->ReleaseStringUTFChars(bundle, bundle_chars);
    gstudy::AcousticEngine engine;
    if (!engine.open(model_path, bundle_path)) { Fail(env, "modelMissing"); return nullptr; }
    const auto result = engine.score(mono, json);
    if (result.code != gstudy::AcousticResult::Code::ok) { Fail(env, "engineError"); return nullptr; }
    jbyteArray bytes = env->NewByteArray(static_cast<jsize>(result.json.size()));
    if (bytes) env->SetByteArrayRegion(bytes, 0, static_cast<jsize>(result.json.size()), reinterpret_cast<const jbyte *>(result.json.data()));
    return bytes;
  } catch (...) { Fail(env, "engineError"); return nullptr; }
}
