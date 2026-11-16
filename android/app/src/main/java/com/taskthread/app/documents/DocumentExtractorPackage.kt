package com.taskthread.app.documents

import com.facebook.react.TurboReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.taskthread.app.specs.NativeDocumentExtractorSpec

class DocumentExtractorPackage : TurboReactPackage() {
  override fun getModule(name: String, context: ReactApplicationContext): NativeModule? =
    if (name == NativeDocumentExtractorSpec.NAME) DocumentExtractorModule(context) else null
  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(NativeDocumentExtractorSpec.NAME to ReactModuleInfo(
      NativeDocumentExtractorSpec.NAME, NativeDocumentExtractorSpec.NAME,
      false, false, false, false, true,
    ))
  }
}
