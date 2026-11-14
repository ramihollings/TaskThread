package com.taskthread.app.download

import java.util.UUID

/** Main-thread observation ownership. Delayed terminal callbacks cannot finish a replacement. */
internal class DownloadAttemptTracker {
    class Attempt internal constructor(val workId: UUID)
    private val current = mutableMapOf<String, Attempt>()

    fun begin(downloadId: String, workId: UUID): Attempt = Attempt(workId).also {
        current[downloadId] = it
    }

    fun accepts(downloadId: String, attempt: Attempt, workId: UUID): Boolean =
        current[downloadId] === attempt && attempt.workId == workId

    fun finish(downloadId: String, attempt: Attempt): Boolean {
        if (current[downloadId] !== attempt) return false
        current.remove(downloadId)
        return true
    }
}
