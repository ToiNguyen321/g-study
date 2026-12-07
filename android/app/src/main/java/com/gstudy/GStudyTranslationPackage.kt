package com.gstudy

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/** Lazily exposes the on-device translator through the existing New Architecture package list. */
class GStudyTranslationPackage : BaseReactPackage() {
  override fun getModule(name: String, context: ReactApplicationContext) =
    if (name == GStudyTranslationModule.NAME) GStudyTranslationModule(context) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    val name = GStudyTranslationModule.NAME
    mapOf(name to ReactModuleInfo(name, GStudyTranslationModule::class.java.name, false, false, false, true))
  }
}
