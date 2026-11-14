package com.taskthread.app.download

import androidx.lifecycle.Observer
import androidx.work.*
import com.facebook.react.bridge.*
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.taskthread.app.specs.NativeDownloadModuleSpec
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.first
import java.io.File
import java.util.*
import androidx.concurrent.futures.await

@ReactModule(name = NativeDownloadModuleSpec.NAME)
class DownloadModule(reactContext: ReactApplicationContext) : NativeDownloadModuleSpec(reactContext) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val downloadDao = DownloadDatabase.getInstance(reactContext).downloadDao()
    private val workManager = WorkManager.getInstance(reactContext)
    // Map to store work observers by download ID
    private data class WorkObservation(
        val attempt: DownloadAttemptTracker.Attempt,
        val observer: Observer<WorkInfo?>
    )
    private val attemptTracker = DownloadAttemptTracker()
    private val workObservers = mutableMapOf<String, WorkObservation>()

    override fun addListener(eventName: String) {
    }

    override fun removeListeners(count: Double) {
    }

    private fun sendEvent(eventName: String, params: WritableMap) {
        reactApplicationContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, params)
    }

    private fun removeWorkObserver(
        downloadId: String,
        expected: DownloadAttemptTracker.Attempt? = null
    ) {
        val observation = workObservers[downloadId] ?: return
        if (expected != null && observation.attempt !== expected) return
        if (!attemptTracker.finish(downloadId, observation.attempt)) return
        workObservers.remove(downloadId)
        workManager.getWorkInfoByIdLiveData(observation.attempt.workId)
            .removeObserver(observation.observer)
    }

    override fun startDownload(url: String, config: ReadableMap, promise: Promise) {
        scope.launch {
            try {
                val downloadId = UUID.randomUUID().toString()

                val destination = config.getString("destination")
                    ?: throw IllegalArgumentException("Destination path is required")

                // Extract authorization token if provided
                val authToken = if (config.hasKey("authToken")) config.getString("authToken") else null

                val networkType = when (config.getString("networkType")) {
                    "WIFI" -> NetworkType.WIFI
                    else -> NetworkType.ANY
                }

                val progressInterval = config.getDouble("progressInterval")?.toLong()
                    ?: DownloadWorker.DEFAULT_PROGRESS_INTERVAL

                val priority = if (config.hasKey("priority")) {
                    config.getInt("priority")
                } else {
                    0
                }

                val download = DownloadEntity(
                    id = downloadId,
                    url = url,
                    destination = destination,
                    totalBytes = 0,
                    downloadedBytes = 0,
                    status = DownloadStatus.QUEUED,
                    priority = priority,
                    networkType = networkType,
                    createdAt = System.currentTimeMillis(),
                    authToken = DownloadCredentials.encrypt(authToken, downloadId)
                )

                withContext(Dispatchers.IO) {
                    downloadDao.insertDownload(download)
                }

                val workRequest = DownloadWorker.createWorkRequest(downloadId, progressInterval)

                // Await persistence before observing this exact attempt.
                workManager.enqueueUniqueWork(
                    getWorkName(downloadId),
                    androidx.work.ExistingWorkPolicy.REPLACE,
                    workRequest
                ).result.await()
                createAndRegisterObserver(downloadId, workRequest.id)

                val response = Arguments.createMap().apply {
                    putString("downloadId", downloadId)
                }
                promise.resolve(response)
            } catch (e: Exception) {
                promise.reject(if (e is DownloadReauthorizationRequired) "DOWNLOAD_AUTH_REQUIRED" else "DOWNLOAD_ERROR",
                    if (e is DownloadReauthorizationRequired) e.message else "Unable to start download")
            }
        }
    }

    override fun reattachDownloadObserver(downloadId: String, promise: Promise) {
        scope.launch {
            try {
                removeWorkObserver(downloadId)
                val download = withContext(Dispatchers.IO) {
                    downloadDao.getDownload(downloadId)
                }

                if (download == null) {
                    promise.reject("DOWNLOAD_NOT_FOUND", "Download not found")
                    return@launch
                }

                val workInfos = workManager.getWorkInfosForUniqueWork(getWorkName(downloadId)).await()
                val workInfo = workInfos.firstOrNull { !it.state.isFinished } ?: workInfos.firstOrNull()
                workInfo?.let { createAndRegisterObserver(downloadId, it.id) }
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("REATTACH_ERROR", e.message)
            }
        }
    }

    override fun getActiveDownloads(promise: Promise) {
        scope.launch {
            try {
                val downloads = withContext(Dispatchers.IO) {
                    downloadDao.getAllDownloads().first()
                        .filter {
                            it.status == DownloadStatus.QUEUED ||
                            it.status == DownloadStatus.RUNNING ||
                            it.status == DownloadStatus.PAUSED
                        }
                }

                val result = Arguments.createArray()
                downloads.forEach { download ->
                    result.pushMap(Arguments.createMap().apply {
                        putString("id", download.id)
                        putString("url", download.url)
                        putString("destination", download.destination)
                        putDouble("progress",
                            if (download.totalBytes > 0)
                                (download.downloadedBytes.toDouble() / download.totalBytes.toDouble()) * 100
                            else 0.0
                        )
                        putString("status", download.status.name)
                    })
                }
                promise.resolve(result)
            } catch (e: Exception) {
                promise.reject("FETCH_ERROR", e.message)
            }
        }
    }

    override fun logDownloadDatabase(promise: Promise) {
        // Kept for JS API compatibility; private download records are never logged.
        promise.resolve(true)
    }

    override fun pauseDownload(downloadId: String, promise: Promise) {
        scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    downloadDao.updateStatus(downloadId, DownloadStatus.PAUSED)
                }
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("PAUSE_ERROR", e.message)
            }
        }
    }

    override fun resumeDownload(downloadId: String, promise: Promise) {
        scope.launch {
            try {
                removeWorkObserver(downloadId)
                val workId = withContext(Dispatchers.IO) {
                    val download = downloadDao.getDownload(downloadId)
                    if (download != null) {
                        downloadDao.updateStatus(downloadId, DownloadStatus.QUEUED)

                        // Create new work request only if there isn't one running
                        val workName = getWorkName(downloadId)
                        val workInfo = workManager.getWorkInfosForUniqueWork(workName).await().firstOrNull { !it.state.isFinished }
                        if (workInfo == null || workInfo.state.isFinished) {
                            val workRequest = DownloadWorker.createWorkRequest(downloadId)
                            workManager.enqueueUniqueWork(
                                workName,
                                androidx.work.ExistingWorkPolicy.REPLACE,
                                workRequest
                            ).result.await()
                            workRequest.id
                        } else {
                            workInfo.id
                        }
                    } else {
                        null
                    }
                }
                workId?.let { createAndRegisterObserver(downloadId, it) }
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject(if (e is DownloadReauthorizationRequired) "DOWNLOAD_AUTH_REQUIRED" else "RESUME_ERROR",
                    if (e is DownloadReauthorizationRequired) e.message else "Unable to resume download")
            }
        }
    }

    override fun retryDownload(downloadId: String, promise: Promise) {
        scope.launch {
            try {
                removeWorkObserver(downloadId)
                val workId = withContext(Dispatchers.IO) {
                    val download = downloadDao.getDownload(downloadId)
                    if (download != null) {
                        downloadDao.updateStatus(downloadId, DownloadStatus.QUEUED)
                        val workRequest = DownloadWorker.createWorkRequest(downloadId)
                        workManager.enqueueUniqueWork(getWorkName(downloadId), ExistingWorkPolicy.REPLACE, workRequest)
                            .result.await()
                        workRequest.id
                    } else {
                        null
                    }
                }
                workId?.let { createAndRegisterObserver(downloadId, it) }
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject(if (e is DownloadReauthorizationRequired) "DOWNLOAD_AUTH_REQUIRED" else "RETRY_ERROR",
                    if (e is DownloadReauthorizationRequired) e.message else "Unable to retry download")
            }
        }
    }

    override fun cancelDownload(downloadId: String, promise: Promise) {
        scope.launch {
            try {
                // First update the database to mark as cancelled
                withContext(Dispatchers.IO) {
                    val download = downloadDao.getDownload(downloadId)
                    if (download != null) {
                        downloadDao.updateStatus(downloadId, DownloadStatus.CANCELLED, "Download cancelled by user")

                        // Clean up the partial download file
                        val file = File(download.destination)
                        if (file.exists()) {
                            file.delete()
                        }
                    }
                }

                // Cancel the work using the work name format
                val workName = getWorkName(downloadId)
                val operation = workManager.cancelUniqueWork(workName)

                // Wait for cancellation to complete
                withContext(Dispatchers.IO) {
                    try {
                        operation.result.await()
                    } catch (e: Exception) {
                    }
                }

                // Force stop any ongoing work
                workManager.pruneWork()

                // Send cancellation event to notify the JS side
                sendCancellationEvent(downloadId)

                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("CANCEL_ERROR", e.message)
            }
        }
    }

    private fun sendProgressEvent(downloadId: String, bytesWritten: Long, totalBytes: Long) {
        val params = Arguments.createMap().apply {
            putString("downloadId", downloadId)
            putDouble("bytesWritten", bytesWritten.toDouble())
            putDouble("totalBytes", totalBytes.toDouble())
            putDouble("progress", if (totalBytes > 0) (bytesWritten.toDouble() / totalBytes.toDouble()) * 100 else 0.0)
        }
        sendEvent("onDownloadProgress", params)
    }

    private fun sendCompletionEvent(downloadId: String, filePath: String) {
        val params = Arguments.createMap().apply {
            putString("downloadId", downloadId)
            putString("filePath", filePath)
        }
        sendEvent("onDownloadComplete", params)
    }

    private fun sendFailureEvent(downloadId: String, error: String) {
        val params = Arguments.createMap().apply {
            putString("downloadId", downloadId)
            putString("error", error)
        }
        sendEvent("onDownloadFailed", params)
    }

    private fun sendCancellationEvent(downloadId: String) {
        val params = Arguments.createMap().apply {
            putString("downloadId", downloadId)
            putString("message", "Download cancelled by user")
        }
        sendEvent("onDownloadCancelled", params)
    }

    override fun onCatalystInstanceDestroy() {
        // Clean up all observers
        workObservers.keys.toList().forEach { downloadId -> removeWorkObserver(downloadId) }
        workObservers.clear()
        super.onCatalystInstanceDestroy()
        scope.cancel()
    }

    private fun createAndRegisterObserver(downloadId: String, workId: UUID) {
        removeWorkObserver(downloadId)
        val attempt = attemptTracker.begin(downloadId, workId)
        val observer = Observer<WorkInfo?> { workInfo ->
            if (workInfo == null || !attemptTracker.accepts(downloadId, attempt, workInfo.id)) return@Observer
            when (workInfo.state) {
                WorkInfo.State.RUNNING -> {
                    val progress = workInfo.progress.getLong(DownloadWorker.KEY_PROGRESS, 0)
                    val total = workInfo.progress.getLong(DownloadWorker.KEY_TOTAL, 0)
                    sendProgressEvent(downloadId, progress, total)
                }
                WorkInfo.State.SUCCEEDED, WorkInfo.State.FAILED -> {
                    scope.launch {
                        val downloadInfo = withContext(Dispatchers.IO) { downloadDao.getDownload(downloadId) }
                        // DAO suspension may outlive this observation and overlap a replacement.
                        if (!attemptTracker.accepts(downloadId, attempt, workInfo.id)) return@launch
                        if (downloadInfo != null) {
                            if (workInfo.state == WorkInfo.State.SUCCEEDED) {
                                sendCompletionEvent(downloadId, downloadInfo.destination)
                            } else {
                                sendFailureEvent(downloadId, downloadInfo.error ?: "Unknown error")
                            }
                        }
                        removeWorkObserver(downloadId, attempt)
                    }
                }
                WorkInfo.State.CANCELLED -> removeWorkObserver(downloadId, attempt)
                else -> Unit
            }
        }
        // Register ownership before observeForever, which may emit synchronously.
        workObservers[downloadId] = WorkObservation(attempt, observer)
        workManager.getWorkInfoByIdLiveData(workId).observeForever(observer)
    }

    companion object {
        private fun getWorkName(downloadId: String) = "download_$downloadId"
    }
}
