package com.taskthread.app.documents

import java.io.InputStream
import java.io.OutputStream

/** Byte budget is checked before each write; provider-reported lengths are irrelevant. */
object BoundedStreams {
  fun copy(input: InputStream, output: OutputStream, maxBytes: Long, checkActive: () -> Unit): Long {
    require(maxBytes in 1..(256L * 1024 * 1024)) {"Invalid file import size limit."}
    val buffer = ByteArray(64 * 1024)
    var total = 0L
    var emptyReads = 0
    while (true) {
      checkActive()
      val count = input.read(buffer)
      checkActive()
      if (count < 0) break
      if (count == 0) {emptyReads++; require(emptyReads <= 16) {"The source stopped providing file data."}; continue}
      emptyReads = 0
      total += count
      require(total <= maxBytes) {"The file exceeds its import size limit."}
      output.write(buffer, 0, count)
    }
    require(total > 0) {"The imported file is empty."}
    return total
  }
}
