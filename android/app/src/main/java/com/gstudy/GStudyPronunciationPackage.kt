package com.gstudy

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class GStudyPronunciationPackage : BaseReactPackage() {
  override fun getModule(name: String, context: ReactApplicationContext): NativeModule? =
    if (name == GStudyPronunciationModule.NAME) GStudyPronunciationModule(context) else null
  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(GStudyPronunciationModule.NAME to ReactModuleInfo(GStudyPronunciationModule.NAME,
      GStudyPronunciationModule.NAME, false, false, false, true))
  }
}
