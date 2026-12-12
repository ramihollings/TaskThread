package com.taskthread.app.share

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.CancellationSignal
import android.widget.Toast
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File
import java.lang.ref.WeakReference
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference
import java.util.concurrent.TimeUnit
import java.io.InputStream
import com.taskthread.app.documents.BoundedStreams
import org.json.JSONObject

/** Owns only the app's share cache. Every item waits for a visible user decision. */
object ShareInbox {
  val worker = Executors.newSingleThreadExecutor()
  var reactContext = WeakReference<ReactApplicationContext>(null)
  private val scheduled = AtomicInteger(0)
  private val timeouts = Executors.newScheduledThreadPool(2)
  private fun notice(context: Context, message: String) {Handler(Looper.getMainLooper()).post {Toast.makeText(context, message, Toast.LENGTH_LONG).show()}}
  private fun errorItem(id: String, message: String) = JSONObject().put("id", id).put("kind", "error").put("name", "Shared item").put("uri", "").put("text", "").put("type", "").put("size", 0).put("error", message)
  private fun root(context: Context) = File(context.cacheDir, "thread-shares").apply {mkdirs()}
  private fun directory(context: Context, id: String): File {
    require(Regex("^[a-f0-9-]{36}$").matches(id)) {"Invalid shared-item identifier."}
    return File(root(context), id)
  }
  private fun notifyReady() {
    reactContext.get()?.let {context ->
      if (context.hasActiveReactInstance()) {
        try {context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("TaskThreadShareReady", null)} catch (_: Exception) {}
      }
    }
  }
  fun accept(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_SEND) return
    // Consume this activity's intent once; config recreation cannot duplicate an import.
    intent.action = Intent.ACTION_MAIN
    val app = context.applicationContext
    val copied = Intent(intent)
    if (scheduled.incrementAndGet() > 5) {
      scheduled.decrementAndGet()
      notice(app, "The share inbox is busy. Review pending shares and share this item again.")
      return
    }
    worker.execute {
      try {
      cleanup(app)
      val current = root(app).listFiles()?.count {it.isDirectory} ?: 0
      if (current >= 5) {notice(app, "The share inbox holds five items. Review pending shares, then share this item again."); notifyReady(); return@execute}
      val id = UUID.randomUUID().toString()
      val directory = directory(app, id).apply {mkdirs()}
      val metadata = errorItem(id, "")
      val signal = CancellationSignal()
      val sourceStream = AtomicReference<InputStream?>(null)
      val deadline = timeouts.schedule({signal.cancel(); try {sourceStream.get()?.close()} catch (_: Exception) {}}, 5, TimeUnit.MINUTES)
      try {
        @Suppress("DEPRECATION")
        val stream: Uri? = copied.getParcelableExtra(Intent.EXTRA_STREAM)
          ?: copied.clipData?.takeIf {it.itemCount == 1}?.getItemAt(0)?.uri
        if (stream == null) {
          val text = copied.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString() ?: throw IllegalArgumentException("This share contains no supported text or file.")
          require(text.isNotBlank() && text.length <= 100_000) {"Shared text must contain 1 to 100,000 characters."}
          metadata.put("kind", "text").put("name", "Shared text").put("text", text).put("type", "text/plain").put("size", text.toByteArray(Charsets.UTF_8).size)
        } else {
          require(stream.scheme == "content" && stream.authority != null && !stream.authority!!.startsWith(app.packageName)) {"Only a file shared by another app through a content provider is supported."}
          val resolver = app.contentResolver
          // The declared type is only routing metadata; document/audio import validates contents later.
          val mime = (copied.type ?: "").take(160)
          var displayName = "Shared file"
          var declaredSize = -1L
          resolver.query(stream, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null, signal)?.use {cursor ->
            if (cursor.moveToFirst()) {
              val nameColumn = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
              val sizeColumn = cursor.getColumnIndex(OpenableColumns.SIZE)
              if (nameColumn >= 0 && !cursor.isNull(nameColumn)) displayName = cursor.getString(nameColumn).take(180)
              if (sizeColumn >= 0 && !cursor.isNull(sizeColumn)) declaredSize = cursor.getLong(sizeColumn)
            }
          }
          displayName = displayName.replace(Regex("[\\p{Cntrl}/\\\\]"), " ").trim().ifEmpty {"Shared file"}
          val lower = displayName.lowercase()
          val image = mime in setOf("image/png", "image/jpeg", "image/webp")
          val extension = when {
            image -> if (mime == "image/jpeg") "jpg" else mime.substringAfter('/')
            mime == "application/pdf" || lower.endsWith(".pdf") -> "pdf"
            mime == "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || lower.endsWith(".docx") -> "docx"
            mime == "text/plain" || lower.endsWith(".txt") -> "txt"
            mime.startsWith("audio/") -> lower.substringAfterLast('.', "audio").takeIf {Regex("[a-z0-9]{1,8}").matches(it)} ?: "audio"
            else -> throw IllegalArgumentException("Share a PNG, JPEG, WebP, PDF, TXT, DOCX, audio file or plain text.")
          }
          val audio = mime.startsWith("audio/") && extension !in listOf("pdf", "docx", "txt")
          val limit = if (audio) 256L * 1024 * 1024 else 20L * 1024 * 1024
          require(declaredSize <= limit) {"This shared file is too large. Images and documents allow 20 MiB. Audio allows 256 MiB."}
          val alreadyCached = root(app).walkTopDown().filter {it.isFile}.sumOf {it.length()}
          require(alreadyCached + maxOf(0, declaredSize) <= 512L * 1024 * 1024) {"The share inbox is full. Review or dismiss pending shares first."}
          val file = File(directory, "shared.$extension")
          var total = 0L
          val started = SystemClock.elapsedRealtime()
          resolver.openAssetFileDescriptor(stream, "r", signal)?.createInputStream()?.use {input ->
            sourceStream.set(input)
            file.outputStream().use {output ->
              total = BoundedStreams.copy(input, output, minOf(limit, 512L * 1024 * 1024 - alreadyCached)) {
                signal.throwIfCanceled()
                require(SystemClock.elapsedRealtime() - started <= 300_000) {"The source app took too long to share this file. Save it locally and try again."}
              }
            }
          } ?: throw IllegalArgumentException("The source app did not grant access to this file. Share it again.")
          require(total > 0) {"The shared file is empty."}
          if (image) SharedImage.decodeOptions(file)
          val title = if (displayName.lowercase().endsWith(".$extension") || image) displayName else "$displayName.$extension"
          val kind = when { image -> "image"; audio -> "audio"; else -> "document" }
          metadata.put("kind", kind).put("name", title).put("uri", file.absolutePath).put("type", mime).put("size", total)
        }
      } catch (error: Exception) {
        directory.listFiles()?.forEach {it.delete()}
        metadata.put("kind", "error").put("error", error.message ?: "The shared item could not be read.")
      } finally {deadline.cancel(false); sourceStream.set(null)}
      try {
        val part = File(directory, "metadata.part")
        part.writeText(metadata.toString())
        check(part.renameTo(File(directory, "metadata.json"))) {"Could not save shared-item review."}
      } catch (_: Exception) {directory.deleteRecursively()}
      notifyReady()
      } catch (_: Exception) {notice(app, "The shared item could not be saved. Free device storage and share it again.")}
      finally {scheduled.decrementAndGet()}
    }
  }
  private fun cleanup(context: Context) {
    root(context).listFiles()?.forEach {directory ->
      if (!directory.isDirectory || !Regex("^[a-f0-9-]{36}$").matches(directory.name)) return@forEach
      val metadata = File(directory, "metadata.json")
      if (!metadata.exists() || System.currentTimeMillis() - metadata.lastModified() > 24L * 60 * 60 * 1000) directory.deleteRecursively()
    }
  }
  fun pending(context: Context): List<JSONObject> {
    cleanup(context)
    // Creating a temporary reviewed TXT must not move the current item behind a later share.
    return root(context).listFiles()?.filter {it.isDirectory}?.sortedBy {File(it, "metadata.json").lastModified()}?.take(5)?.mapNotNull {directory ->
      try {
        val file = File(directory, "metadata.json")
        if (file.length() > 800_000) return@mapNotNull errorItem(directory.name, "This pending share is damaged. Dismiss it and share the original again.")
        val value = JSONObject(file.readText())
        if (value.getString("id") != directory.name || value.optString("kind") !in listOf("text", "image", "document", "audio", "error") || value.optString("name").length > 200 || value.optString("text").length > 100_000) return@mapNotNull errorItem(directory.name, "This pending share is damaged. Dismiss it and share the original again.")
        val uri = value.optString("uri")
        if (uri.isNotEmpty() && (!File(uri).canonicalPath.startsWith(directory.canonicalPath + File.separator) || !File(uri).isFile)) {
          value.put("kind", "error").put("uri", "").put("error", "The temporary shared file is no longer available. Share it again.")
        }
        value
      } catch (_: Exception) {errorItem(directory.name, "This pending share could not be read. Dismiss it and share the original again.")}
    } ?: emptyList()
  }
  fun dismiss(context: Context, id: String) {
    val directory = directory(context, id)
    check(!directory.exists() || directory.deleteRecursively()) {"Could not remove the temporary shared copy. Try again."}
  }
}
