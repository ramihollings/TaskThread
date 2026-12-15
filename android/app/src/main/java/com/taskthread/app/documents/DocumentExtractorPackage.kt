package com.taskthread.app.documents

import com.facebook.react.TurboReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.taskthread.app.specs.NativeDocumentExtractorSpec
import com.taskthread.app.specs.NativeEvidencePlayerSpec

class DocumentExtractorPackage : TurboReactPackage() {
  override fun getModule(name: String, context: ReactApplicationContext): NativeModule? =
    when (name) {
      NativeDocumentExtractorSpec.NAME -> DocumentExtractorModule(context)
      NativeEvidencePlayerSpec.NAME -> EvidencePlayerModule(context)
      else -> null
    }
  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    listOf(NativeDocumentExtractorSpec.NAME, NativeEvidencePlayerSpec.NAME).associateWith {
      ReactModuleInfo(it, it, false, false, false, false, true)
    }
  }
}
