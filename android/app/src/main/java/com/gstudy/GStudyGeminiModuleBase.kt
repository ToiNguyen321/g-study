package com.gstudy

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import java.security.MessageDigest

/** Retains identical SHA-256 cache addresses across Debug and Release builds. */
abstract class GStudyGeminiModuleBase(context: ReactApplicationContext) :
  NativeGStudyGeminiSpec(context) {
  final override fun digest(input: String, promise: Promise) {
    val bytes = MessageDigest.getInstance("SHA-256").digest(input.encodeToByteArray())
    promise.resolve(bytes.joinToString("") { "%02x".format(it) })
  }
}
