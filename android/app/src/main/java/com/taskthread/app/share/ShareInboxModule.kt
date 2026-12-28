package com.taskthread.app.share

import android.content.Intent
import android.net.Uri
import java.io.File
import android.provider.CalendarContract
import com.facebook.react.BaseReactPackage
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
  // Serialized with share dismissal and expiry on ShareInbox.worker.
  private var recognized: Pair<String, List<SharedImage.Word>>? = null
  private fun imageFile(id: String): File {
    val item = ShareInbox.pending(context).firstOrNull {
      it.optString("id") == id && it.optString("kind") == "image"
    } ?: throw IllegalArgumentException("Image expired. Share it again.")
    return File(item.getString("uri"))
  }
  override fun readImageText(id: String, promise: Promise) {
    ShareInbox.worker.execute {
      try {
        recognized = null
        val result = SharedImage.recognize(imageFile(id))
        recognized = id to result.words
        promise.resolve(result.text)
      } catch (error: Exception) {
        promise.reject("E_SHARE_OCR", "Could not read this image. Try a clearer screenshot or enter the text.", error)
      }
    }
  }

  private val uuid = Regex("[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}")
  private val previewRoot get() = File(context.noBackupFilesDir, "knot-previews")
  private fun location(id: String): File {
    require(uuid.matches(id))
    return File(previewRoot, id)
  }
  private fun thumbnail(dir: File) = File(dir, "preview.jpg")

  override fun saveKnotPreview(id: String, noteId: String, approved: String, promise: Promise) {
    ShareInbox.worker.execute {
      try {
        require(approved.isNotBlank() && approved.length <= 4000)
        val target = location(noteId)
        val source = imageFile(id)
        check(target.mkdirs())
        try {
          val words = recognized?.takeIf { it.first == id }?.second.orEmpty()
          SharedImage.writePreview(source, target, words, approved)
          promise.resolve(Uri.fromFile(thumbnail(target)).toString())
        } catch (error: Exception) {
          target.deleteRecursively()
          throw error
        }
      } catch (error: Exception) {
        promise.reject("E_PREVIEW_WRITE", "Could not keep this image. Free space or choose text only.", error)
      }
    }
  }

  override fun listKnotPreviews(promise: Promise) {
    ShareInbox.worker.execute {
      try {
        val items = Arguments.createArray()
        previewRoot.listFiles()?.forEach { dir ->
          if (uuid.matches(dir.name)) {
            if (!thumbnail(dir).isFile) dir.deleteRecursively()
            else items.pushMap(Arguments.createMap().apply {
              putString("id", dir.name)
              putString("uri", Uri.fromFile(thumbnail(dir)).toString())
            })
          }
        }
        promise.resolve(items)
      } catch (error: Exception) {
        promise.reject("E_PREVIEW_LIST", "Could not load saved images.", error)
      }
    }
  }

  override fun knotPreviewLayout(noteId: String, promise: Promise) {
    ShareInbox.worker.execute {
      try {
        val layout = File(location(noteId), "regions.json")
        check(layout.length() in 1L..800000L)
        promise.resolve(layout.readText())
      } catch (error: Exception) {
        promise.reject("E_PREVIEW_READ", "Could not load image layout.", error)
      }
    }
  }

  override fun removeKnotPreview(noteId: String, promise: Promise) {
    ShareInbox.worker.execute {
      try {
        val dir = location(noteId)
        check(!dir.exists() || dir.deleteRecursively())
        promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("E_PREVIEW_REMOVE", "Could not remove saved image.", error)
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
    val activity = context.currentActivity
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
      if (recognized?.first == id) recognized = null
      try {ShareInbox.dismiss(context, id); promise.resolve(null)} catch (error: Exception) {promise.reject("E_SHARE_REMOVE", error.message, error)}
    }
  }
  override fun invalidate() {
    if (ShareInbox.reactContext.get() === context) ShareInbox.reactContext.clear()
    super.invalidate()
  }
}
class ShareInboxPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == NativeShareInboxSpec.NAME) ShareInboxModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(NativeShareInboxSpec.NAME to ReactModuleInfo(
      NativeShareInboxSpec.NAME, ShareInboxModule::class.java.name,
      canOverrideExistingModule = false, needsEagerInit = false,
      isCxxModule = false, isTurboModule = true,
    ))
  }
}
