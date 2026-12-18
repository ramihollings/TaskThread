package com.taskthread.app.documents

import android.graphics.BitmapFactory
import android.media.MediaExtractor
import android.media.MediaFormat
import android.util.Base64
import com.facebook.react.bridge.Promise
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** No configurable URL, redirects, interceptors, retries, cookies or Firebase credentials. */
internal class PersonalEvidenceRequest(cache: File) {
  private val folder = File(cache, "evidence").canonicalFile
  private val worker = Executors.newSingleThreadExecutor()
  private val client = OkHttpClient.Builder()
    .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false)
    .callTimeout(50, TimeUnit.SECONDS).readTimeout(48, TimeUnit.SECONDS).build()
  private val cleanup = client.newBuilder().callTimeout(6, TimeUnit.SECONDS).build()
  private var active: String? = null
  private var call: Call? = null
  private var cancelled = false
  private class Rejected(val code: String) : Exception()

  private fun snapshot(id: String, suffix: String, limit: Long): File {
    require(Regex("[0-9a-f-]{36}").matches(id))
    val file = File(folder, "$id.$suffix").canonicalFile
    require(file.parentFile == folder && file.isFile && file.length() in 12L..limit)
    return file
  }

  private fun inspectClip(file: File): Long {
    val header = ByteArray(8)
    require(file.inputStream().use { it.read(header) } == 8 && String(header, 4, 4, Charsets.US_ASCII) == "ftyp")
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(file.absolutePath)
      require(extractor.trackCount == 2)
      val types = mutableSetOf<String>()
      var duration = 0L
      for (i in 0..1) {
        val track = extractor.getTrackFormat(i)
        val type = track.getString(MediaFormat.KEY_MIME)?.substringBefore('/') ?: error("Missing track")
        val us = track.getLong(MediaFormat.KEY_DURATION)
        require(us in 1..30_000_000L)
        duration = maxOf(duration, (us + 999) / 1000)
        if (type == "video") {
          val width = track.getInteger(MediaFormat.KEY_WIDTH)
          val height = track.getInteger(MediaFormat.KEY_HEIGHT)
          require(width > 0 && height > 0 && width.toLong() * height <= 1920 * 1080)
        }
        types.add(type)
      }
      require(types == setOf("audio", "video"))
      return duration
    } finally {
      extractor.release()
    }
  }

  private fun imageUrl(id: String): String {
    val file = snapshot(id, "image", 2L * 1024 * 1024)
    val info = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.absolutePath, info)
    require(info.outMimeType in listOf("image/jpeg", "image/png"))
    require(info.outWidth in 1..4096 && info.outHeight in 1..4096 && info.outWidth * info.outHeight <= 12000000)
    return "data:" + info.outMimeType + ";base64," + Base64.encodeToString(file.readBytes(), Base64.NO_WRAP)
  }

  private fun send(key: String, path: String, body: RequestBody?): JSONObject {
    val req = Request.Builder().url("https://api.openai.com/v1/$path")
      .header("Authorization", "Bearer $key")
    val task = if (body == null) cleanup.newCall(req.delete().build()) else client.newCall(req.post(body).build())
    if (body != null) synchronized(this) {
      if (cancelled) throw Rejected("E_CANCELLED")
      call = task
    }
    task.execute().use { response ->
      if (!response.isSuccessful) throw Rejected("E_OPENAI_" + response.code)
      val source = checkNotNull(response.body).source()
      require(!source.request(8L * 1024 * 1024 + 1))
      return JSONObject(source.readUtf8())
    }
  }

  private fun analyze(key: String, videoId: String, imageId: String, request: String): String {
    val prompt = JSONObject(request)
    require(prompt.getString("model") == "gpt-6.3-astra" && !prompt.getBoolean("store"))
    require(prompt.getInt("max_output_tokens") in 1..4096 && prompt.optInt("max_tool_calls", 0) in 0..4)
    val content = prompt.getJSONArray("input").getJSONObject(0).getJSONArray("content")
    val clip = if (videoId.isEmpty()) null else snapshot(videoId, "mp4", 6L * 1024 * 1024)
    val duration = if (clip == null) 0L else inspectClip(clip)
    require(clip != null || imageId.isNotEmpty())
    if (imageId.isNotEmpty()) {
      content.getJSONObject(if (clip == null) 0 else 1).put("image_url", imageUrl(imageId))
    }
    var fileId: String? = null
    try {
      if (clip != null) {
        val form = MultipartBody.Builder().setType(MultipartBody.FORM)
          .addFormDataPart("purpose", "user_data")
          .addFormDataPart("expires_after[anchor]", "created_at")
          .addFormDataPart("expires_after[seconds]", "3600")
          .addFormDataPart("file", "review.mp4", clip.asRequestBody("video/mp4".toMediaType())).build()
        val id = send(key, "files", form).getString("id")
        require(Regex("file-[a-zA-Z0-9_-]{1,128}").matches(id))
        fileId = id
        content.getJSONObject(0).put("file_id", id)
      }
      val response = send(key, "responses", prompt.toString().toRequestBody("application/json".toMediaType()))
      return JSONObject().put("durationMs", duration).put("file", fileId).put("response", response).toString()
    } finally {
      // A stop cancels analysis but must never prevent deletion of a known upload.
      if (fileId != null) {
        try {
          val result = send(key, "files/$fileId", null)
          require(result.getBoolean("deleted") && result.getString("id") == fileId)
        } catch (_: Exception) {
          throw Rejected("E_CLEANUP")
        }
      }
    }
  }

  @Synchronized
  fun start(id: String, key: String, video: String, image: String, request: String, promise: Promise) {
    if (active != null || worker.isShutdown) {
      promise.reject("E_BUSY", "A check is already running.")
      return
    }
    active = id
    cancelled = false
    worker.execute {
      try {
        val result = analyze(key, video, image, request)
        synchronized(this) { if (cancelled) throw Rejected("E_CANCELLED") }
        promise.resolve(result)
      } catch (error: Exception) {
        val code = when (error) {
          is Rejected -> error.code
          is IllegalArgumentException -> "E_MEDIA"
          else -> "E_REVIEW"
        }
        promise.reject(code, "Could not complete this review.")
      } finally {
        synchronized(this) { call = null; active = null }
      }
    }
  }

  @Synchronized
  fun cancel(id: String) {
    if (id == active) {
      cancelled = true
      call?.cancel()
    }
  }

  @Synchronized
  fun close() {
    active?.let { cancel(it) }
    worker.shutdown()
  }
}
