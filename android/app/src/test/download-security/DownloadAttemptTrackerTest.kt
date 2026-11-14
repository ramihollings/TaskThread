package com.taskthread.app.download

import java.util.UUID

fun verifyDownloadAttemptTracking() {
    val tracker = DownloadAttemptTracker()
    val oldWorkId = UUID.randomUUID()
    val newWorkId = UUID.randomUUID()
    val old = tracker.begin("download", oldWorkId)
    val retry = tracker.begin("download", newWorkId)
    val events = mutableListOf<String>()
    fun deliver(attempt: DownloadAttemptTracker.Attempt, id: UUID, state: String) {
        if (tracker.accepts("download", attempt, id)) events.add(state)
    }
    // LiveData may synchronously deliver a cached FAILED row after replacement.
    deliver(retry, oldWorkId, "FAILED")
    deliver(old, oldWorkId, "FAILED")
    check(events.isEmpty())
    // A terminal callback suspended before retry must not remove its new registration.
    check(!tracker.finish("download", old))
    deliver(retry, newWorkId, "RUNNING")
    deliver(retry, newWorkId, "SUCCEEDED")
    check(events == listOf("RUNNING", "SUCCEEDED"))
    check(tracker.finish("download", retry))
    check(!tracker.accepts("download", retry, newWorkId))
    println("Stale retry observation regression passed")
}
