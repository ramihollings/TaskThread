package com.taskthread.app.documents

import android.net.Uri
import android.os.CancellationSignal
import android.system.Os
import android.system.OsConstants
import com.facebook.react.TurboReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.taskthread.app.specs.NativeBoundedFileSpec
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

@ReactModule(name = NativeBoundedFileSpec.NAME)
class BoundedFileModule(private val context: ReactApplicationContext) : NativeBoundedFileSpec(context) {
  private class Operation {
    val signal = CancellationSignal()
    @Volatile var cancelled = false
    @Volatile var input: InputStream? = null
    @Volatile var timedOut = false
  }
  private val operations = ConcurrentHashMap<String, Operation>()
  private val worker = Executors.newFixedThreadPool(2)
  private val timeouts = Executors.newScheduledThreadPool(2)
  override fun getName() = NativeBoundedFileSpec.NAME
  @Synchronized
  override fun copyFile(source: String, destination: String, maxBytes: Double, operationId: String, promise: Promise) {
    if (!maxBytes.isFinite() || maxBytes != maxBytes.toLong().toDouble() || maxBytes !in 1.0..(256.0 * 1024 * 1024) || !Regex("^[a-zA-Z0-9-]{1,120}$").matches(operationId)) {promise.reject("E_FILE_ARGUMENT", "Invalid file import limit or identifier."); return}
    if (operations.size >= 4 || operations.containsKey(operationId)) {promise.reject("E_FILE_BUSY", "Another file import is using this operation."); return}
    val operation = Operation()
    operations[operationId] = operation
    worker.execute {
      var owned: File? = null
      val deadline = timeouts.schedule({
        operation.timedOut = true
        operation.cancelled = true
        operation.signal.cancel()
        try {operation.input?.close()} catch (_: Exception) {}
      }, 5, TimeUnit.MINUTES)
      try {
        val outputFile = File(destination)
        val canonical = outputFile.canonicalFile
        val roots = listOf(File(context.filesDir, "documents"), File(context.filesDir, "meetings")).map {it.canonicalPath + File.separator}
        val evidence = canonical.parentFile == File(context.cacheDir, "evidence").canonicalFile &&
          canonical.name.matches(Regex("[0-9a-f-]{36}[.](mp4|image)")) && maxBytes <= 6291456.0
        require(outputFile.isAbsolute && (evidence || roots.any {canonical.path.startsWith(it)}) && canonical.parentFile?.isDirectory == true) {"Imported files must stay inside private app storage."}
        if (operation.cancelled) throw InterruptedException("File import cancelled.")
        val uri = Uri.parse(source)
        val input = if (uri.scheme == "content") {
          context.contentResolver.openAssetFileDescriptor(uri, "r", operation.signal)?.createInputStream() ?: throw IllegalArgumentException("The source app did not grant access to this file.")
        } else {
          require(uri.scheme == null || (uri.scheme == "file" && uri.host.isNullOrEmpty() && uri.query == null && uri.fragment == null)) {"Only a local file can be imported."}
          val local = if (uri.scheme == "file") uri.path ?: "" else source
          val file = File(local)
          require(file.isAbsolute && file.isFile) {"The source is not a readable local file."}
          FileInputStream(file)
        }
        operation.input = input
        input.use {stream ->
          if (operation.cancelled) throw InterruptedException("File import cancelled.")
          val descriptor = Os.open(canonical.path, OsConstants.O_WRONLY or OsConstants.O_CREAT or OsConstants.O_EXCL or OsConstants.O_NOFOLLOW, 384)
          owned = canonical
          val count = try {
            FileOutputStream(descriptor).use {output ->
              val bytes = BoundedStreams.copy(stream, output, maxBytes.toLong()) {
                if (operation.cancelled) throw InterruptedException("File import cancelled.")
              }
              if (operation.cancelled) throw InterruptedException("File import cancelled.")
              output.fd.sync()
              bytes
            }
          } finally {
            // Android streams created from an existing descriptor do not own it.
            if (descriptor.valid()) Os.close(descriptor)
          }
          synchronized(operation) {
            if (operation.cancelled) throw InterruptedException("File import cancelled.")
            promise.resolve(count.toDouble())
          }
        }
      } catch (error: Exception) {
        val removed = owned?.let {file -> !file.exists() || file.delete()} ?: true
        promise.reject(if (operation.cancelled) "E_FILE_CANCELLED" else "E_FILE_COPY", if (!removed) "Import failed and its partial file could not be removed. Free storage and retry." else if (operation.timedOut) "The source app took too long. Save the file locally and import it again." else error.message ?: "The file could not be imported.", error)
      } finally {deadline.cancel(false); operation.input = null; operations.remove(operationId, operation)}
    }
  }
  override fun cancelCopy(operationId: String, promise: Promise) {
    operations[operationId]?.let {operation -> synchronized(operation) {
      operation.cancelled = true
      operation.signal.cancel()
      try {operation.input?.close()} catch (_: Exception) {}
    }}
    promise.resolve(null)
  }
  override fun invalidate() {
    operations.values.forEach {operation -> operation.cancelled = true; operation.signal.cancel(); try {operation.input?.close()} catch (_: Exception) {}}
    worker.shutdown()
    timeouts.shutdown()
    super.invalidate()
  }
}
class BoundedFilePackage : TurboReactPackage() {
  override fun getModule(name: String, context: ReactApplicationContext): NativeModule? = if (name == NativeBoundedFileSpec.NAME) BoundedFileModule(context) else null
  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {mapOf(NativeBoundedFileSpec.NAME to ReactModuleInfo(NativeBoundedFileSpec.NAME, NativeBoundedFileSpec.NAME, false, false, false, false, true))}
}
