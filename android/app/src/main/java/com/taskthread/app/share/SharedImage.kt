package com.taskthread.app.share

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject

internal object SharedImage {
  /** Check the actual format and decoded size before preview or recognition. */
  fun decodeOptions(file: File): BitmapFactory.Options {
    require(file.length() in 1L..(20L * 1024 * 1024)) { "Image must be 20 MiB or smaller." }
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, bounds)
    require(bounds.outMimeType in setOf("image/jpeg", "image/png", "image/webp")) {
      "Share a PNG, JPEG or WebP image."
    }
    val pixels = bounds.outWidth.toLong() * bounds.outHeight
    require(bounds.outWidth in 1..16384 && bounds.outHeight in 1..16384 && pixels <= 32_000_000) {
      "Crop this image to 32 megapixels or less and share it again."
    }
    return BitmapFactory.Options().apply {
      inSampleSize = 1
      while (pixels / inSampleSize / inSampleSize > 4_000_000) inSampleSize *= 2
    }
  }

  // Both OCR and the private thumbnail use the same upright pixel coordinates.
  private fun decode(file: File): Bitmap {
    val bitmap = BitmapFactory.decodeFile(file.path, decodeOptions(file))
      ?: throw IllegalArgumentException("Unreadable image.")
    val orientation = runCatching {
      ExifInterface(file.path).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)
    }.getOrDefault(1)
    val matrix = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.setScale(-1f, 1f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.setScale(1f, -1f)
      ExifInterface.ORIENTATION_ROTATE_90 -> matrix.setRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> matrix.setRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> matrix.setRotate(270f)
      ExifInterface.ORIENTATION_TRANSPOSE -> { matrix.setRotate(90f); matrix.postScale(-1f, 1f) }
      ExifInterface.ORIENTATION_TRANSVERSE -> { matrix.setRotate(270f); matrix.postScale(-1f, 1f) }
      else -> return bitmap
    }
    val upright = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
    if (upright !== bitmap) bitmap.recycle()
    return upright
  }

  // Ephemeral. Only the current review can contribute word positions.
  data class Word(val term: String, val x: Int, val y: Int, val width: Int, val height: Int)
  data class Recognition(val text: String, val words: List<Word>)
  private val token = Regex("[\\p{L}\\p{N}]+")
  fun recognize(file: File): Recognition {
    val bitmap = decode(file)
    val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    try {
      val result = Tasks.await(recognizer.process(InputImage.fromBitmap(bitmap, 0)), 30, TimeUnit.SECONDS)
      val words = result.textBlocks.asSequence().flatMap { it.lines }.flatMap { it.elements }
        .mapNotNull { element ->
          val rect = element.boundingBox ?: return@mapNotNull null
          val term = token.find(element.text.lowercase())?.value ?: return@mapNotNull null
          if (term.length > 64 || !rect.intersect(0, 0, bitmap.width, bitmap.height)) return@mapNotNull null
          Word(term, rect.left, rect.top, rect.width(), rect.height())
        }.take(2000).toList()
      return Recognition(result.text, words)
    } finally {
      recognizer.close()
    }
  }

  // Re-encoding removes original GPS, filename, EXIF, and embedded thumbnails.
  fun writePreview(file: File, directory: File, words: List<Word>, approved: String) {
    val bitmap = decode(file)
    try {
      val allowed = token.findAll(approved.lowercase()).map { it.value }.toHashSet()
      val boxes = JSONArray()
      for (word in words) {
        if (word.term in allowed) {
          boxes.put(JSONArray().put(word.term).put(word.x).put(word.y).put(word.width).put(word.height))
        }
      }
      val metadata = JSONObject().put("width", bitmap.width).put("height", bitmap.height).put("boxes", boxes)
      File(directory, "regions.json").writeText(metadata.toString())
      File(directory, "preview.jpg").outputStream().use {
        check(bitmap.compress(Bitmap.CompressFormat.JPEG, 85, it))
      }
    } finally {
      bitmap.recycle()
    }
  }
}
