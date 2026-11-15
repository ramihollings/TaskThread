package com.taskthread.app.audio

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.taskthread.app.specs.NativeAudioNormalizerSpec
import java.io.File
import java.nio.ByteBuffer
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

@ReactModule(name = NativeAudioNormalizerSpec.NAME)
class AudioNormalizerModule(context: ReactApplicationContext) : NativeAudioNormalizerSpec(context) {
  private class Operation(val id: String) {
    @Volatile var cancelled = false
    val waiters = mutableListOf<Promise>()
  }
  private val lock = Any()
  private val executor = Executors.newSingleThreadExecutor()
  private var active: Operation? = null
  private var invalidated = false

  override fun getName() = NativeAudioNormalizerSpec.NAME

  override fun normalizeAudio(inputPath: String, outputDirectory: String, operationId: String, promise: Promise) {
    if (operationId.isBlank() || operationId.length > 200) {
      promise.reject("E_AUDIO_ARGUMENT", "A unique operation ID is required")
      return
    }
    val operation = synchronized(lock) {
      if (invalidated) { promise.reject("E_AUDIO_UNAVAILABLE", "Audio importer has stopped"); return }
      if (active != null) null else Operation(operationId).also { active = it }
    }
    if (operation == null) { promise.reject("E_AUDIO_BUSY", "Another audio import is running"); return }
    try { executor.execute {
      var writer: SegmentedWavWriter? = null
      var result: com.facebook.react.bridge.WritableMap? = null
      var failure: Throwable? = null
      try {
        val input = localFile(inputPath)
        require(input.isFile && input.canRead()) { "Audio must be a readable local file" }
        require(input.length() in 1..(256L * 1024 * 1024)) { "Audio must be no larger than 256 MiB" }
        val directory = ownedOutputDirectory(outputDirectory)
        checkCancelled(operation)
        val currentWriter = SegmentedWavWriter(directory, UUID.randomUUID().toString()) { checkCancelled(operation) }
        writer = currentWriter
        decode(input, currentWriter, operation)
        currentWriter.finish()
        checkCancelled(operation)
        result = Arguments.createMap().apply {
          putArray("segments", Arguments.createArray().apply { currentWriter.files.forEach { pushString(it.absolutePath) } })
          putDouble("durationMs", currentWriter.totalSamples * 1000.0 / 16000)
        }
      } catch (error: Throwable) { failure = error }
      // A cancellation racing finalization takes ownership before result publication.
      synchronized(lock) {
        if (operation.cancelled && failure == null) failure = InterruptedException("Audio import cancelled")
        if (failure != null) {
          try { writer?.abort() } catch (cleanupError: Throwable) { failure = cleanupError }
        }
        if (active === operation) active = null
        if (failure == null) promise.resolve(result)
        else promise.reject(if (operation.cancelled) "E_AUDIO_CANCELLED" else "E_AUDIO_NORMALIZE", failure!!.message, failure)
        operation.waiters.forEach {
          if (failure?.message == "Could not remove partial imported audio") it.reject("E_AUDIO_CLEANUP", failure!!.message)
          else it.resolve(null)
        }
      }
    } } catch (error: RejectedExecutionException) {
      synchronized(lock) {
        if (active === operation) active = null
        promise.reject("E_AUDIO_UNAVAILABLE", "Audio importer has stopped", error)
        operation.waiters.forEach { it.resolve(null) }
      }
    }
  }

  override fun cancelAudioNormalization(operationId: String, promise: Promise) {
    synchronized(lock) {
      val operation = active
      if (operation == null || operation.id != operationId) promise.resolve(null)
      else { operation.cancelled = true; operation.waiters.add(promise) }
    }
  }

  override fun invalidate() {
    synchronized(lock) { invalidated = true; active?.cancelled = true }
    executor.shutdown()
    super.invalidate()
  }

  private fun checkCancelled(operation: Operation) {
    if (operation.cancelled) throw InterruptedException("Audio import cancelled")
  }

  private fun localFile(value: String): File {
    val path = if (value.startsWith("file://")) {
      val uri = Uri.parse(value)
      require(uri.authority.isNullOrEmpty() && uri.query == null && uri.fragment == null) { "Only local file paths are supported" }
      uri.path ?: error("Invalid local file path")
    } else value
    require(path.startsWith("/") && !path.contains('\u0000')) { "Only absolute local file paths are supported" }
    return File(path).canonicalFile
  }

  private fun ownedOutputDirectory(path: String): File {
    val directory = localFile(path)
    val roots = listOfNotNull(reactApplicationContext.filesDir, reactApplicationContext.cacheDir,
      reactApplicationContext.noBackupFilesDir, reactApplicationContext.getExternalFilesDir(null), reactApplicationContext.externalCacheDir)
    require(roots.any { directory.path.startsWith(it.canonicalPath + File.separator) }) { "Audio output must be inside app storage" }
    require((directory.isDirectory || directory.mkdirs()) && directory.canWrite()) { "Cannot create the audio output directory" }
    require(directory.canonicalFile == directory) { "Audio output path changed" }
    return directory
  }

  private fun decode(input: File, writer: SegmentedWavWriter, operation: Operation) {
    val extractor = MediaExtractor()
    var codec: MediaCodec? = null
    try {
      extractor.setDataSource(input.absolutePath)
      val track = (0 until extractor.trackCount).firstOrNull {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
      } ?: error("This file has no supported audio track")
      extractor.selectTrack(track)
      val format = extractor.getTrackFormat(track)
      if (format.containsKey(MediaFormat.KEY_DURATION)) require(format.getLong(MediaFormat.KEY_DURATION) <= 3600L * 1000000) { "Audio exceeds the 60 minute limit" }
      val mime = format.getString(MediaFormat.KEY_MIME) ?: error("Missing audio format")
      var pcm: StreamingPcm? = null
      fun consume(buffer: ByteBuffer, actualFormat: MediaFormat, raw: Boolean = false) {
        checkCancelled(operation)
        val rate = actualFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        val channels = actualFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        if (raw) require(actualFormat.containsKey(MediaFormat.KEY_PCM_ENCODING)) { "This PCM source does not declare its sample format" }
        val encoding = if (actualFormat.containsKey(MediaFormat.KEY_PCM_ENCODING)) actualFormat.getInteger(MediaFormat.KEY_PCM_ENCODING) else 2
        if (pcm == null) pcm = StreamingPcm(rate, channels, encoding) { writer.write(it) }
        pcm!!.accept(buffer)
      }
      if (mime == "audio/raw") {
        val buffer = ByteBuffer.allocate(256 * 1024)
        while (true) {
          checkCancelled(operation)
          buffer.clear()
          val size = extractor.readSampleData(buffer, 0)
          if (size < 0) break
          require(size <= buffer.capacity()) { "PCM packet exceeds the import buffer limit" }
          buffer.position(0); buffer.limit(size)
          consume(buffer, format, true)
          if (!extractor.advance()) break
        }
      } else {
        val decoder = MediaCodec.createDecoderByType(mime)
        codec = decoder
        decoder.configure(format, null, null, 0)
        decoder.start()
        val info = MediaCodec.BufferInfo()
        var endedInput = false
        var endedOutput = false
        var outputFormat: MediaFormat? = null
        var stalled = 0
        while (!endedOutput) {
          checkCancelled(operation)
          var progressed = false
          if (!endedInput) {
            val index = decoder.dequeueInputBuffer(10000)
            if (index >= 0) {
              val buffer = decoder.getInputBuffer(index) ?: error("Decoder input unavailable")
              val sampleSize = extractor.sampleSize
              require(sampleSize <= buffer.capacity()) { "Compressed audio packet exceeds the decoder buffer limit" }
              val size = extractor.readSampleData(buffer, 0)
              if (size < 0) {
                decoder.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                endedInput = true
              } else {
                decoder.queueInputBuffer(index, 0, size, extractor.sampleTime.coerceAtLeast(0), 0)
                extractor.advance()
              }
              progressed = true
            }
          }
          when (val index = decoder.dequeueOutputBuffer(info, 10000)) {
            MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
              val changed = decoder.outputFormat
              if (pcm != null) error("Audio changes PCM format during decoding")
              outputFormat = changed
              progressed = true
            }
            else -> if (index >= 0) {
              try {
                if (info.size > 0 && info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0) {
                  val buffer = decoder.getOutputBuffer(index) ?: error("Decoder output unavailable")
                  buffer.position(info.offset); buffer.limit(info.offset + info.size)
                  consume(buffer, outputFormat ?: decoder.outputFormat)
                }
                endedOutput = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
              } finally { decoder.releaseOutputBuffer(index, false) }
              progressed = true
            }
          }
          stalled = if (progressed) 0 else stalled + 1
          check(stalled < 1500) { "Audio decoder stopped making progress" }
        }
      }
      pcm?.finish()
    } finally {
      try { codec?.stop() } catch (_: Exception) { }
      codec?.release()
      extractor.release()
    }
  }
}
