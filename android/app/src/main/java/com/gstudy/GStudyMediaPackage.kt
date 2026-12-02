package com.gstudy

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class GStudyMediaPackage : BaseReactPackage() {
  override fun getModule(name: String, context: ReactApplicationContext) =
    if (name == NativeGStudyMediaSpec.NAME) GStudyMediaModule(context) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    val name = NativeGStudyMediaSpec.NAME
    mapOf(name to ReactModuleInfo(name, GStudyMediaModule::class.java.name, false, false, false, true))
  }
}
