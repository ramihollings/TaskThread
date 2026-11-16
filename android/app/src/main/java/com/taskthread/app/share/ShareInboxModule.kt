package com.taskthread.app.share

import com.facebook.react.TurboReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.taskthread.app.specs.NativeShareInboxSpec
import java.lang.ref.WeakReference

@ReactModule(name = NativeShareInboxSpec.NAME)
class ShareInboxModule(private val context: ReactApplicationContext) : NativeShareInboxSpec(context) {
  init {ShareInbox.reactContext = WeakReference(context)}
  override fun getName() = NativeShareInboxSpec.NAME
  override fun getPendingShares(promise: Promise) {
    ShareInbox.worker.execute {
      try {
        val items = Arguments.createArray()
        ShareInbox.pending(context).forEach {item ->
          items.pushMap(Arguments.createMap().apply {
            for (key in listOf("id", "kind", "name", "uri", "text", "type", "error")) putString(key, item.optString(key))
            putDouble("size", item.optDouble("size", 0.0))
          })
        }
        promise.resolve(items)
      } catch (error: Exception) {promise.reject("E_SHARE_READ", "Could not open shared items.", error)}
    }
  }
  override fun dismissShare(id: String, promise: Promise) {
    ShareInbox.worker.execute {
      try {ShareInbox.dismiss(context, id); promise.resolve(null)} catch (error: Exception) {promise.reject("E_SHARE_REMOVE", error.message, error)}
    }
  }
  override fun invalidate() {
    if (ShareInbox.reactContext.get() === context) ShareInbox.reactContext.clear()
    super.invalidate()
  }
}
class ShareInboxPackage : TurboReactPackage() {
  override fun getModule(name: String, context: ReactApplicationContext): NativeModule? = if (name == NativeShareInboxSpec.NAME) ShareInboxModule(context) else null
  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(NativeShareInboxSpec.NAME to ReactModuleInfo(NativeShareInboxSpec.NAME, NativeShareInboxSpec.NAME, false, false, false, false, true))
  }
}
