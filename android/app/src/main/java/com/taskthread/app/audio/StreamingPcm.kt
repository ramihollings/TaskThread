package com.taskthread.app.audio

import java.io.File
import java.io.RandomAccessFile
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

/** No Android dependencies: PCM framing, downmix, bounded resampling and WAV finalization. */
internal class StreamingPcm(
  private val sampleRate: Int,
  private val channels: Int,
  private val encoding: Int,
  private val emit: (Short) -> Unit,
) {
  init {
    require(sampleRate in 8000..192000) { "Unsupported decoded sample rate: $sampleRate" }
    require(channels in 1..8) { "Unsupported decoded channel count: $channels" }
  }

  private val bytesPerSample = when (encoding) {
    3 -> 1 // Android ENCODING_PCM_8BIT (unsigned)
    2 -> 2 // ENCODING_PCM_16BIT
    21 -> 3 // ENCODING_PCM_24BIT_PACKED
    4, 22 -> 4 // ENCODING_PCM_FLOAT / ENCODING_PCM_32BIT
    else -> throw IllegalArgumentException("Unsupported decoded PCM encoding: $encoding")
  }
  private val frame = ByteArray(channels * bytesPerSample)
  private var pending = 0
  private var frameIndex = -1L
  private var outputFrames = 0L
  private var previous = 0.0
  // A causal windowed-sinc low-pass prevents high-rate source aliasing into speech.
  private val coefficients: DoubleArray = if (sampleRate > 16000) {
    val cutoff = 7200.0 / sampleRate
    DoubleArray(63) { tap ->
      val x = tap - 31.0
      val sinc = if (x == 0.0) 2 * cutoff else sin(2 * PI * cutoff * x) / (PI * x)
      sinc * (0.54 - 0.46 * cos(2 * PI * tap / 62))
    }.also { values -> val sum = values.sum(); values.indices.forEach { values[it] /= sum } }
  } else doubleArrayOf(1.0)
  private val history = DoubleArray(coefficients.size)
  private var historyIndex = 0
  var inputFrames: Long = 0
    private set


  fun accept(bytes: java.nio.ByteBuffer) {
    while (bytes.hasRemaining()) {
      frame[pending++] = bytes.get()
      if (pending == frame.size) {
        pending = 0
        inputFrames++
        require(inputFrames <= sampleRate.toLong() * 3600) { "Audio exceeds the 60 minute limit" }
        var mono = 0.0
        for (channel in 0 until channels) mono += sample(channel * bytesPerSample)
        mono /= channels
        require(mono.isFinite()) { "Audio contains invalid PCM samples" }
        history[historyIndex] = mono
        var filtered = 0.0
        for (tap in coefficients.indices) {
          filtered += coefficients[tap] * history[(historyIndex - tap + history.size) % history.size]
        }
        historyIndex = (historyIndex + 1) % history.size
        frameIndex++
        if (frameIndex == 0L) previous = filtered
        // Integer phase accounting avoids accumulated drift at 44.1kHz over an hour.
        while ((outputFrames + 1) * sampleRate <= inputFrames * 16000) {
          val position = (outputFrames + 1) * sampleRate / 16000.0 - 1
          val fraction = (position - (frameIndex - 1)).coerceIn(0.0, 1.0)
          val value = previous + fraction * (filtered - previous)
          emit((value.coerceIn(-1.0, 1.0) * 32767).roundToInt().toShort())
          outputFrames++
        }
        previous = filtered
      }
    }
  }

  fun finish() { require(pending == 0) { "Decoded audio ended with an incomplete PCM frame" } }

  private fun sample(offset: Int): Double {
    fun unsigned(i: Int) = frame[offset + i].toInt() and 255
    return when (encoding) {
      3 -> (unsigned(0) - 128) / 128.0
      2 -> ((unsigned(0) or (unsigned(1) shl 8)).toShort()) / 32768.0
      21 -> ((unsigned(0) shl 8) or (unsigned(1) shl 16) or (unsigned(2) shl 24)) / 2147483648.0
      22 -> (unsigned(0) or (unsigned(1) shl 8) or (unsigned(2) shl 16) or (unsigned(3) shl 24)) / 2147483648.0
      4 -> Float.fromBits(unsigned(0) or (unsigned(1) shl 8) or (unsigned(2) shl 16) or (unsigned(3) shl 24)).toDouble()
      else -> error("Unsupported PCM")
    }
  }
}

/** Only ever removes files it exclusively created; never deletes the supplied directory. */
internal class SegmentedWavWriter(
  private val directory: File,
  private val token: String,
  private val segmentSamples: Long = 16000L * 180,
  private val checkCancelled: () -> Unit,
) {
  val files = mutableListOf<File>()
  private var stream: RandomAccessFile? = null
  private var samplesInSegment = 0L
  private val buffer = ByteArray(16384)
  private var buffered = 0
  var totalSamples = 0L
    private set

  fun write(sample: Short) {
    checkCancelled()
    require(totalSamples < 16000L * 3600) { "Audio exceeds the 60 minute limit" }
    if (stream == null) {
      val file = File(directory, "normalized-$token-${files.size}.wav")
      check(file.createNewFile()) { "Cannot create a unique audio segment" }
      files.add(file)
      stream = RandomAccessFile(file, "rw")
      stream!!.write(ByteArray(44))
      samplesInSegment = 0
    }
    buffer[buffered++] = (sample.toInt() and 255).toByte()
    buffer[buffered++] = ((sample.toInt() ushr 8) and 255).toByte()
    samplesInSegment++
    totalSamples++
    if (buffered == buffer.size) flush()
    if (samplesInSegment == segmentSamples) finishSegment()
  }

  private fun flush() { if (buffered > 0) { stream!!.write(buffer, 0, buffered); buffered = 0 } }

  private fun finishSegment() {
    val current = stream ?: return
    flush()
    current.seek(0)
    fun le(value: Long, count: Int) { repeat(count) { current.write(((value ushr (8 * it)) and 255).toInt()) } }
    current.writeBytes("RIFF"); le(samplesInSegment * 2 + 36, 4); current.writeBytes("WAVEfmt ")
    le(16, 4); le(1, 2); le(1, 2); le(16000, 4); le(32000, 4); le(2, 2); le(16, 2)
    current.writeBytes("data"); le(samplesInSegment * 2, 4)
    current.close()
    stream = null
  }

  fun finish() { finishSegment(); require(totalSamples > 0) { "The selected audio contains no samples" } }
  fun abort() {
    try { stream?.close() } finally {
      stream = null
      var failed = false
      files.forEach { if (it.exists() && !it.delete()) failed = true }
      check(!failed) { "Could not remove partial imported audio" }
    }
  }
}
