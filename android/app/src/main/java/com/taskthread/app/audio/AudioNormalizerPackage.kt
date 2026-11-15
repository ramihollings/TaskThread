package com.taskthread.app.audio

import com.facebook.react.TurboReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.taskthread.app.specs.NativeAudioNormalizerSpec

class AudioNormalizerPackage : TurboReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == NativeAudioNormalizerSpec.NAME) AudioNormalizerModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(NativeAudioNormalizerSpec.NAME to ReactModuleInfo(
      NativeAudioNormalizerSpec.NAME, NativeAudioNormalizerSpec.NAME,
      false, false, false, false, true,
    ))
  }
}
