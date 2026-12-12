package com.taskthread.app.share

import android.content.Intent
import android.provider.CalendarContract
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
  override fun readImageText(id: String, promise: Promise) {
    ShareInbox.worker.execute {
      try {
        // Resolve the ID in the same validated, expiring inbox used for review.
        val item = ShareInbox.pending(context).firstOrNull {
          it.optString("id") == id && it.optString("kind") == "image"
        } ?: throw IllegalArgumentException("Image expired. Share it again.")
        promise.resolve(SharedImage.recognize(java.io.File(item.getString("uri"))))
      } catch (error: Exception) {
        promise.reject("E_SHARE_OCR", "Could not read this image. Try a clearer screenshot or enter the text.", error)
      }
    }
  }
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
  // ACTION_INSERT opens an editable draft without calendar permissions. Launch
  // directly so package visibility filters cannot hide installed calendars.
  override fun draftCalendarEvent(title: String, startsAt: Double, promise: Promise) {
    val activity = currentActivity
    if (activity == null || title.isBlank() || !startsAt.isFinite() || startsAt <= System.currentTimeMillis()) {
      promise.reject("E_CALENDAR_DRAFT", "Choose a future time and try again.")
      return
    }
    val draft = Intent(Intent.ACTION_INSERT, CalendarContract.Events.CONTENT_URI).apply {
      putExtra(CalendarContract.Events.TITLE, title)
      putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, startsAt.toLong())
      putExtra(CalendarContract.EXTRA_EVENT_END_TIME, startsAt.toLong() + 15 * 60_000L)
    }
    activity.runOnUiThread {
      try {
        activity.startActivity(draft)
        promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("E_CALENDAR_UNAVAILABLE", "Could not open a calendar editor.", error)
      }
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
