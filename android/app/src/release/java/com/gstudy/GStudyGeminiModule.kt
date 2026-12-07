package com.gstudy

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext

/** Release retains the local hash contract without linking the Gemini transport or vault. */
class GStudyGeminiModule(context: ReactApplicationContext) : GStudyGeminiModuleBase(context) {
  override fun configurationId(promise: Promise) = rejectUnavailable(promise)

  override fun saveKey(key: String, promise: Promise) = rejectUnavailable(promise)

  override fun removeKey(promise: Promise) = rejectUnavailable(promise)

  override fun request(
    requestId: String, model: String, body: String, configurationId: String,
    candidateKey: String, promise: Promise,
  ) = rejectUnavailable(promise)

  override fun cancel(requestId: String) = Unit

  private fun rejectUnavailable(promise: Promise) {
    promise.reject("unavailable", "Gemini is unavailable in this build")
  }
}
