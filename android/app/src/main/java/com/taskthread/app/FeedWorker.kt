package com.taskthread.app

import android.content.Context
import androidx.work.*
import okhttp3.Call
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.Request
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/** No model, login, notebook or mail access. Only user-selected public feeds. */
class FeedWorker(context: Context, parameters: WorkerParameters) : Worker(context, parameters) {
  companion object {
    private const val NAME = "thread-public-feeds"
    @Volatile private var active: Call? = null
    private fun prefs(context: Context) = context.getSharedPreferences(NAME, Context.MODE_PRIVATE)
    fun sources(context: Context) = prefs(context).getStringSet("urls", emptySet()).orEmpty().toSet()
    fun file(context: Context, url: String): File {
      val id = MessageDigest.getInstance("SHA-256").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }
      return File(context.cacheDir, "$NAME-$id")
    }

    @Synchronized fun configure(context: Context, urls: List<String>): Boolean {
      require(urls.size <= 4)
      for (value in urls) {
        val url = value.toHttpUrl()
        require(value.length <= 2048 && url.isHttps && url.port == 443 &&
          url.username.isEmpty() && url.password.isEmpty() && url.fragment == null)
      }
      val old = sources(context)
      if (old.isEmpty() && urls.isEmpty()) return true
      active?.cancel()
      val saved = prefs(context).edit().putStringSet("urls", urls.toSet()).commit()
      for (url in old - urls.toSet()) file(context, url).delete()
      val manager = WorkManager.getInstance(context)
      if (!saved || urls.isEmpty()) {
        manager.cancelUniqueWork(NAME)
        return saved
      }
      val request = PeriodicWorkRequestBuilder<FeedWorker>(12, TimeUnit.HOURS)
        .setInitialDelay(1, TimeUnit.HOURS)
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.UNMETERED)
          .setRequiresBatteryNotLow(true).setRequiresStorageNotLow(true).build()).build()
      manager.enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.UPDATE, request)
      return true
    }
  }

  @Volatile private var current: Call? = null
  override fun onStopped() { current?.cancel() }

  override fun doWork(): Result {
    val client = feedClient()
    for (url in sources(applicationContext)) {
      if (isStopped) break
      val dest = file(applicationContext, url)
      val temp = File(dest.path + ".part")
      try {
        val call = client.newCall(Request.Builder().url(url).header("User-Agent", "TaskThread/1.0 RSS reader").build())
        synchronized(Companion) {
          if (isStopped || url !in sources(applicationContext)) return Result.success()
          current = call
          active = call
        }
        call.execute().use { response ->
          if (!response.isSuccessful) return@use
          val input = response.body?.source() ?: return@use
          if (input.request(2097153L)) return@use
          temp.writeBytes(input.readByteArray())
          synchronized(Companion) {
            if (!isStopped && !call.isCanceled() && url in sources(applicationContext)) temp.renameTo(dest)
          }
        }
      } catch (_: Exception) {
        // Keep the last usable cache and wait for the next scheduled check.
      } finally {
        temp.delete()
        synchronized(Companion) { if (current === active) active = null }
        current = null
      }
    }
    return Result.success()
  }
}
