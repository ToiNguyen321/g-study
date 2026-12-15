package com.gstudy

/** Private JNI boundary. Target/result bytes use standard UTF-8, avoiding JNI
 * modified-UTF8 corruption of supplementary characters in the submitted text.
 */
internal class PronunciationNativeCore {
  external fun revision(): String
  external fun score(model: String, bundle: String, samples: FloatArray, rate: Int, target: ByteArray): ByteArray
  external fun validate(model: String, bundle: String): Boolean
  companion object { init { System.loadLibrary("gstudy_pronunciation") } }
}
