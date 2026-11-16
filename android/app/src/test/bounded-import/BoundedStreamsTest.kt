package com.taskthread.app.documents
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream

private fun rejects(block: () -> Unit) {var rejected = false; try {block()} catch (_: Exception) {rejected = true}; check(rejected)}
fun main() {
  val bytes = ByteArray(180000) {(it % 251).toByte()}
  val output = ByteArrayOutputStream()
  check(BoundedStreams.copy(ByteArrayInputStream(bytes), output, bytes.size.toLong()) {} == bytes.size.toLong())
  check(output.toByteArray().contentEquals(bytes))
  val oversized = ByteArrayOutputStream()
  rejects {BoundedStreams.copy(ByteArrayInputStream(bytes), oversized, 65537) {}}
  check(oversized.size() <= 65537) {"A lying source wrote past its hard limit."}
  rejects {BoundedStreams.copy(ByteArrayInputStream(byteArrayOf()), ByteArrayOutputStream(), 20) {}}
  val zeroReader = object : InputStream() {override fun read() = 0; override fun read(buffer: ByteArray, offset: Int, length: Int) = 0}
  rejects {BoundedStreams.copy(zeroReader, ByteArrayOutputStream(), 20) {}}
  var cancelled = false
  val cancellationReader = object : InputStream() {override fun read() = 1; override fun read(buffer: ByteArray, offset: Int, length: Int): Int {cancelled = true; buffer[offset] = 1; return 1}}
  val cancelledOutput = ByteArrayOutputStream()
  rejects {BoundedStreams.copy(cancellationReader, cancelledOutput, 20) {if (cancelled) throw InterruptedException()}}
  check(cancelledOutput.size() == 0) {"Cancellation during read must prevent the next write."}
  val brokenOutput = object : OutputStream() {override fun write(value: Int) {throw IllegalStateException("Disk full")}}
  rejects {BoundedStreams.copy(ByteArrayInputStream(bytes), brokenOutput, bytes.size.toLong()) {}}
  println("Bounded import stream checks passed: exact bytes, overflow, empty source, stalled source, cancellation and write failure.")
}
