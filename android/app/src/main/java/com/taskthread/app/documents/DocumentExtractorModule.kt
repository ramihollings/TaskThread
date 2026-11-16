package com.taskthread.app.documents

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.taskthread.app.specs.NativeDocumentExtractorSpec
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import java.io.File
import java.io.Writer
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/** Text only: never renders, follows links, launches actions or sends content. */
@ReactModule(name = NativeDocumentExtractorSpec.NAME)
class DocumentExtractorModule(private val context: ReactApplicationContext) : NativeDocumentExtractorSpec(context) {
  private val worker = Executors.newSingleThreadExecutor()
  private data class Operation(val id: String, val cancelled: AtomicBoolean = AtomicBoolean(false))
  private var active: Operation? = null
  override fun getName() = NativeDocumentExtractorSpec.NAME

  @Synchronized
  override fun extractPdf(path: String, operationId: String, promise: Promise) {
    if (active != null) { promise.reject("E_DOCUMENT_BUSY", "Another PDF import is running."); return }
    if (!Regex("^[a-zA-Z0-9-]{1,120}$").matches(operationId)) { promise.reject("E_DOCUMENT_ARGUMENT", "Invalid import identifier."); return }
    val operation = Operation(operationId)
    active = operation
    worker.execute {
      try {
        val file = File(path).canonicalFile
        val root = File(context.filesDir, "documents").canonicalFile
        if (!file.path.startsWith(root.path + File.separator) || !file.isFile || file.length() !in 1..(20L * 1024 * 1024)) {
          throw IllegalArgumentException("PDF must be a nonempty app-owned file no larger than 20 MiB.")
        }
        PDFBoxResourceLoader.init(context)
        val memory = MemoryUsageSetting.setupMixed(8L * 1024 * 1024, 64L * 1024 * 1024).setTempDir(context.cacheDir)
        PDDocument.load(file, memory).use { document ->
          if (document.isEncrypted || !document.currentAccessPermission.canExtractContent()) {throw IllegalArgumentException("Unlock this PDF and allow text extraction before importing it.")}
          if (document.numberOfPages !in 1..500) {throw IllegalArgumentException("PDFs must contain between 1 and 500 pages.")}
          val pages = Arguments.createArray()
          var total = 0
          val stripper = PDFTextStripper()
          stripper.sortByPosition = true
          for (page in 1..document.numberOfPages) {
            if (operation.cancelled.get()) {throw InterruptedException("Document import cancelled.")}
            stripper.startPage = page
            stripper.endPage = page
            val text = StringBuilder()
            val writer = object : Writer() {
              override fun write(buffer: CharArray, offset: Int, length: Int) {
                if (operation.cancelled.get()) {throw InterruptedException("Document import cancelled.")}
                if (total + length > 1_000_000) {throw IllegalArgumentException("PDF text exceeds the 1 million character limit. Split it into smaller files.")}
                total += length
                text.append(buffer, offset, length)
              }
              override fun flush() {}
              override fun close() {}
            }
            stripper.writeText(document, writer)
            pages.pushMap(Arguments.createMap().apply {putInt("page", page); putString("text", text.toString())})
          }
          synchronized(this) {
            if (operation.cancelled.get()) {throw InterruptedException("Document import cancelled.")}
            promise.resolve(Arguments.createMap().apply {putArray("pages", pages)})
          }
        }
      } catch (error: Exception) {
        promise.reject(if (operation.cancelled.get()) "E_DOCUMENT_CANCELLED" else "E_DOCUMENT_EXTRACT", error.message ?: "This PDF could not be read.", error)
      } finally {synchronized(this) {if (active === operation) active = null}}
    }
  }

  @Synchronized
  override fun cancelExtraction(operationId: String, promise: Promise) {
    if (active?.id == operationId) active?.cancelled?.set(true)
    // The extraction promise settles after the worker has released the file.
    promise.resolve(null)
  }
  override fun invalidate() {
    synchronized(this) {active?.cancelled?.set(true)}
    worker.shutdown()
    super.invalidate()
  }
}
