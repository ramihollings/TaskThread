package com.taskthread.app.share

import android.graphics.BitmapFactory
import android.media.ExifInterface
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File
import java.util.concurrent.TimeUnit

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

  /** Called only from the inbox worker after the user taps Read text. */
  fun recognize(file: File): String {
    val bitmap = BitmapFactory.decodeFile(file.path, decodeOptions(file))
      ?: throw IllegalArgumentException("Unreadable image.")
    val rotation = when (runCatching {
      ExifInterface(file.path).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)
    }.getOrDefault(1)) {
      ExifInterface.ORIENTATION_ROTATE_90 -> 90
      ExifInterface.ORIENTATION_ROTATE_180 -> 180
      ExifInterface.ORIENTATION_ROTATE_270 -> 270
      else -> 0
    }
    val image = InputImage.fromBitmap(bitmap, rotation)
    val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    return try {
      Tasks.await(recognizer.process(image), 30, TimeUnit.SECONDS).text
    } finally {
      recognizer.close()
    }
  }
}
