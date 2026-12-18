package com.taskthread.app.documents

import android.app.AlertDialog
import android.media.MediaPlayer
import android.net.Uri
import android.view.WindowManager
import android.widget.MediaController
import android.widget.VideoView
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.common.LifecycleState
import com.facebook.react.module.annotations.ReactModule
import com.taskthread.app.R
import com.taskthread.app.specs.NativeEvidencePlayerSpec
import java.io.File

/** Only play a bundled example or a bounded local snapshot. Never send a URI to an external viewer. */
@ReactModule(name = NativeEvidencePlayerSpec.NAME)
class EvidencePlayerModule(private val context: ReactApplicationContext) :
  NativeEvidencePlayerSpec(context), LifecycleEventListener {
  private var current: AlertDialog? = null
  override fun getName() = NativeEvidencePlayerSpec.NAME

  private val personal = PersonalEvidenceRequest(context.cacheDir)
  override fun analyzePersonal(operation: String, apiKey: String, videoId: String, imageId: String, request: String, promise: Promise) =
    personal.start(operation, apiKey, videoId, imageId, request, promise)

  override fun cancelPersonal(operation: String, promise: Promise) {
    personal.cancel(operation)
    promise.resolve(null)
  }

  override fun invalidate() {
    stopSampleVoice()
    personal.close()
    super.invalidate()
  }

  // Only bundled summaries can play. Never pass a filename or URL from JS.
  private var summary: MediaPlayer? = null
  private var completion: Promise? = null

  private fun finishVoice(player: MediaPlayer? = summary, failed: Boolean = false) {
    if (player == null || player !== summary) return
    summary = null
    player.release()
    context.removeLifecycleEventListener(this)
    val result = completion
    completion = null
    if (failed) result?.reject("E_PLAYBACK", "Cannot play this summary.")
    else result?.resolve(null)
  }

  override fun stopSampleVoice() {
    context.runOnUiQueueThread { finishVoice() }
  }

  override fun speakSample(take: String, promise: Promise) {
    val resource = when (take) {
      "A" -> R.raw.tt_thread_a
      "B" -> R.raw.tt_thread_b
      "C" -> R.raw.tt_thread_c
      else -> return promise.reject("E_PLAYBACK", "Unknown example.")
    }
    context.runOnUiQueueThread {
      finishVoice()
      // The React Native review dialog owns focus while the host stays resumed.
      if (current != null || context.lifecycleState != LifecycleState.RESUMED || context.currentActivity == null) {
        promise.reject("E_PLAYBACK", "Sample not visible.")
        return@runOnUiQueueThread
      }
      try {
        val player = checkNotNull(MediaPlayer.create(context, resource))
        summary = player
        completion = promise
        context.addLifecycleEventListener(this)
        player.setOnCompletionListener { finishVoice(it) }
        player.setOnErrorListener { mp, _, _ ->
          finishVoice(mp, failed = true)
          true
        }
        player.start()
      } catch (_: Exception) {
        if (summary == null) promise.reject("E_PLAYBACK", "Cannot open this summary.")
        else finishVoice(failed = true)
      }
    }
  }

  override fun playSample(take: String, startMs: Double, promise: Promise) {
    val resource = when (take) {
      "A" -> R.raw.tt_review_a
      "B" -> R.raw.tt_review_b
      "C" -> R.raw.tt_review_c
      else -> return promise.reject("E_PLAYBACK", "Unknown example.")
    }
    open(startMs, promise, privateClip = false) {
      Uri.parse("android.resource://${context.packageName}/$resource")
    }
  }

  override fun play(id: String, startMs: Double, promise: Promise) = open(startMs, promise, privateClip = true) {
    require(id.matches(Regex("[0-9a-f-]{36}")))
    val root = File(context.cacheDir, "evidence").canonicalFile
    val clip = File(root, "$id.mp4").canonicalFile
    require(clip.parentFile == root && clip.length() in 12L..6291456L)
    val header = ByteArray(8)
    require(clip.inputStream().use { it.read(header) } == 8 && String(header, 4, 4, Charsets.US_ASCII) == "ftyp")
    Uri.fromFile(clip)
  }

  private fun open(startMs: Double, promise: Promise, privateClip: Boolean, source: () -> Uri) {
    context.runOnUiQueueThread {
      try {
        finishVoice()
        val activity = checkNotNull(context.currentActivity)
        require(!activity.isFinishing && !activity.isDestroyed && current == null)
        require(startMs in 0.0..30000.0)
        val uri = source()
        val video = VideoView(activity)
        val dialog = AlertDialog.Builder(activity)
          .setView(video)
          .setPositiveButton(android.R.string.ok, null)
          .create()
        if (privateClip) dialog.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        // Closing before the player is prepared must not count as a successful preview.
        var failed = true
        dialog.setOnDismissListener {
          video.stopPlayback()
          context.removeLifecycleEventListener(this)
          current = null
          if (failed) promise.reject("E_PLAYBACK", "Cannot play this recording.")
          else promise.resolve(null)
        }
        video.setMediaController(MediaController(activity))
        video.setOnErrorListener { _, _, _ ->
          failed = true
          dialog.dismiss()
          true
        }
        video.setOnPreparedListener { player ->
          if (dialog.isShowing) {
            failed = false
            if (android.os.Build.VERSION.SDK_INT >= 26)
              player.seekTo(startMs.toLong(), android.media.MediaPlayer.SEEK_CLOSEST)
            else video.seekTo(startMs.toInt())
            video.start()
          }
        }
        video.setVideoURI(uri)
        dialog.show()
        current = dialog
        context.addLifecycleEventListener(this)
      } catch (_: Exception) {
        promise.reject("E_PLAYBACK", "Cannot open this recording.")
      }
    }
  }

  override fun onHostResume() {}
  override fun onHostPause() {
    finishVoice()
    current?.dismiss()
  }
  override fun onHostDestroy() = onHostPause()
}
