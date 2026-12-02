package com.gstudy

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class GStudyGeminiPackage : BaseReactPackage() {
  override fun getModule(name: String, context: ReactApplicationContext) =
    if (name == NativeGStudyGeminiSpec.NAME) GStudyGeminiModule(context) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    val name = NativeGStudyGeminiSpec.NAME
    mapOf(name to ReactModuleInfo(name, GStudyGeminiModule::class.java.name, false, false, false, true))
  }
}
