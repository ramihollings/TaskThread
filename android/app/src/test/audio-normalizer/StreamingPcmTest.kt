package com.taskthread.app.audio

import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.file.Files
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin
import kotlin.math.sqrt

private fun pcm16(frames: Int, channels: Int = 1, value: (Int, Int) -> Short): ByteArray =
  ByteBuffer.allocate(frames * channels * 2).order(ByteOrder.LITTLE_ENDIAN).apply {
    repeat(frames) { frame -> repeat(channels) { channel -> putShort(value(frame, channel)) } }
  }.array()

private fun decode(rate: Int, channels: Int, encoding: Int, bytes: ByteArray, chunk: Int = 113): List<Short> {
  val result = mutableListOf<Short>()
  val stream = StreamingPcm(rate, channels, encoding) { result.add(it) }
  var offset = 0
  while (offset < bytes.size) {
    val take = minOf(chunk, bytes.size - offset)
    stream.accept(ByteBuffer.wrap(bytes, offset, take)); offset += take
  }
  stream.finish()
  return result
}
private fun rejects(block: () -> Unit) {
  var rejected = false
  try { block() } catch (_: IllegalArgumentException) { rejected = true }
  check(rejected)
}
fun main() {
  val stereo = decode(16000, 2, 2, pcm16(16000, 2) { _, channel -> if (channel == 0) 20000 else -20000 })
  check(stereo.size == 16000 && stereo.all { it == 0.toShort() })
  for (rate in listOf(8000, 16000, 44100, 48000, 96000)) {
    val source = pcm16(rate) { frame, _ -> (sin(2 * PI * 1000 * frame / rate) * 24000).toInt().toShort() }
    val result = decode(rate, 1, 2, source)
    check(result.size == 16000) { "Wrong output frame count for $rate: ${result.size}" }
    check(result == decode(rate, 1, 2, source, 10000)) { "Buffer boundary changes resampling at $rate" }
  }
  val low = decode(48000, 1, 2, pcm16(48000) { i, _ -> (sin(2 * PI * 1000 * i / 48000) * 24000).toInt().toShort() })
  val high = decode(48000, 1, 2, pcm16(48000) { i, _ -> (sin(2 * PI * 12000 * i / 48000) * 24000).toInt().toShort() })
  fun rms(samples: List<Short>) = sqrt(samples.drop(1000).sumOf { it.toDouble() * it } / (samples.size - 1000))
  check(rms(high) < rms(low) * 0.05) { "Downsampling aliases high-frequency energy" }
  val float = ByteBuffer.allocate(12).order(ByteOrder.LITTLE_ENDIAN).putFloat(-1f).putFloat(0f).putFloat(0.5f).array()
  check(decode(16000, 1, 4, float) == listOf((-32767).toShort(), 0.toShort(), 16384.toShort()))
  check(decode(16000, 1, 3, byteArrayOf(0, 128.toByte(), 255.toByte())).map { it.toInt() } == listOf(-32767, 0, 32511))
  check(abs(decode(16000, 1, 21, byteArrayOf(0, 0, 64)).single() - 16384) <= 1)
  check(abs(decode(16000, 1, 22, byteArrayOf(0, 0, 0, 64)).single() - 16384) <= 1)
  rejects { decode(16000, 1, 4, ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putFloat(Float.NaN).array()) }
  rejects { decode(16000, 2, 2, byteArrayOf(1, 2)) }
  rejects { StreamingPcm(192001, 1, 2) {} }
  rejects { StreamingPcm(16000, 9, 2) {} }
  rejects { StreamingPcm(16000, 1, 99) {} }

  val directory = Files.createTempDirectory("normalizer-test").toFile()
  try {
    val untouched = directory.resolve("keep.wav").apply { writeText("original") }
    val writer = SegmentedWavWriter(directory, "fixture", 3) {}
    repeat(7) { writer.write((it * 100).toShort()) }
    writer.finish()
    check(writer.totalSamples == 7L && writer.files.size == 3)
    writer.files.forEachIndexed { index, file ->
      val bytes = file.readBytes()
      val header = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
      val dataBytes = if (index == 2) 2 else 6
      check(bytes.size == 44 + dataBytes)
      check(String(bytes, 0, 4) == "RIFF" && String(bytes, 8, 8) == "WAVEfmt ")
      check(header.getInt(4) == 36 + dataBytes && header.getInt(40) == dataBytes)
      check(header.getShort(20) == 1.toShort() && header.getShort(22) == 1.toShort())
      check(header.getInt(24) == 16000 && header.getInt(28) == 32000)
      check(header.getShort(34) == 16.toShort())
    }
    writer.abort()
    check(writer.files.none { it.exists() } && untouched.readText() == "original")
    var checks = 0
    val cancelled = SegmentedWavWriter(directory, "cancel", 3) { if (++checks == 5) throw InterruptedException() }
    try { repeat(10) { cancelled.write(it.toShort()) }; error("Expected cancellation") }
    catch (_: InterruptedException) { cancelled.abort() }
    check(cancelled.files.none { it.exists() } && untouched.exists())
  } finally { directory.deleteRecursively() }
  println("Streaming PCM: framing, stereo mix, rates, float/8/24/32bit PCM, anti-aliasing, WAV headers, segmentation, cancellation cleanup passed")
}
