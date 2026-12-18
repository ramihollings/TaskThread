package com.taskthread.app.firebase

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.auth.FirebaseAuth
import com.taskthread.app.MainActivity
import java.net.URL
import java.util.Calendar
import java.util.concurrent.TimeUnit
import javax.net.ssl.HttpsURLConnection
import org.json.JSONObject

/** A private, single-use wake. No review text, files or credentials in WorkManager. */
class AgreementReminderWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  companion object {
    private const val TAG = "agreement-reminder"
    private fun account(uid: String) = java.security.MessageDigest.getInstance("SHA-256").digest(uid.toByteArray())
    private fun settings(context: Context) = context.getSharedPreferences(TAG, Context.MODE_PRIVATE)
    private fun epoch(context: Context) = settings(context).getLong("epoch", 0L)

    fun cancel(context: Context, rule: String) {
      val work = WorkManager.getInstance(context)
      if (rule.isEmpty()) {
        settings(context).edit().putLong("epoch", epoch(context) + 1L).apply()
        work.cancelAllWorkByTag(TAG)
      } else {
        work.cancelUniqueWork("$TAG-$rule")
      }
    }

    fun schedule(context: Context, uid: String, id: String, rule: String, at: Long): Boolean {
      if (FirebaseApp.getApps(context).isEmpty()) return false
      if (FirebaseAuth.getInstance().currentUser?.uid != uid) return false
      val manager = context.getSystemService(NotificationManager::class.java)
      if (Build.VERSION.SDK_INT >= 26) {
        manager.createNotificationChannel(
          NotificationChannel(TAG, "Agreement reminders", NotificationManager.IMPORTANCE_DEFAULT)
        )
        if (manager.getNotificationChannel(TAG)?.importance == NotificationManager.IMPORTANCE_NONE) return false
      }
      if (!manager.areNotificationsEnabled()) return false
      val work = OneTimeWorkRequestBuilder<AgreementReminderWorker>()
        .setInputData(workDataOf("id" to id, "rule" to rule, "at" to at, "account" to account(uid), "epoch" to epoch(context)))
        .setInitialDelay(maxOf(0L, at - System.currentTimeMillis()), TimeUnit.MILLISECONDS)
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
        .setBackoffCriteria(BackoffPolicy.LINEAR, 5, TimeUnit.MINUTES)
        .addTag(TAG)
        .build()
      WorkManager.getInstance(context).enqueueUniqueWork("$TAG-$rule", ExistingWorkPolicy.KEEP, work)
        .result.get(10, TimeUnit.SECONDS)
      return true
    }
  }

  override fun doWork(): Result {
    val context = applicationContext
    val id = inputData.getString("id") ?: return Result.failure()
    val rule = inputData.getString("rule") ?: return Result.failure()
    val at = inputData.getLong("at", 0L)
    // A job can outlive an upgrade from an account-enabled build.
    if (FirebaseApp.getApps(context).isEmpty()) return Result.success()
    val auth = FirebaseAuth.getInstance()
    val owner = auth.currentUser?.takeUnless { it.isAnonymous } ?: return Result.success()
    if (!account(owner.uid).contentEquals(inputData.getByteArray("account"))) return Result.success()
    val manager = context.getSystemService(NotificationManager::class.java)
    fun active() = !isStopped && epoch(context) == inputData.getLong("epoch", -1L) &&
      auth.currentUser?.uid == owner.uid && manager.areNotificationsEnabled() &&
      (Build.VERSION.SDK_INT < 26 || manager.getNotificationChannel(TAG)?.importance != NotificationManager.IMPORTANCE_NONE)
    if (!active() || System.currentTimeMillis() - at >= 86400000L) return Result.success()
    fun quiet() = Calendar.getInstance().get(Calendar.HOUR_OF_DAY) !in 8..20
    if (quiet() || System.currentTimeMillis() < at) return Result.retry()

    return try {
      val project = FirebaseApp.getInstance().options.projectId ?: return Result.failure()
      if (!project.matches(Regex("[a-z][a-z0-9-]{4,28}[a-z0-9]"))) return Result.failure()
      val token = Tasks.await(owner.getIdToken(false), 15, TimeUnit.SECONDS).token ?: return Result.retry()
      val proof = Tasks.await(FirebaseAppCheck.getInstance().getAppCheckToken(false), 15, TimeUnit.SECONDS)
      if (!active()) return Result.success()
      val api = URL("https://$project.web.app/v1/agreements").openConnection() as HttpsURLConnection
      val result = try {
        api.instanceFollowRedirects = false
        api.connectTimeout = 10000
        api.readTimeout = 15000
        api.requestMethod = "POST"
        api.doOutput = true
        api.setRequestProperty("Content-Type", "application/json")
        api.setRequestProperty("Authorization", "Bearer $token")
        api.setRequestProperty("X-Firebase-AppCheck", proof.token)
        val request = JSONObject().put("action", "claimReminder").put("ownerUid", owner.uid)
          .put("id", id).put("reminderId", rule)
        api.outputStream.use { it.write(request.toString().toByteArray()) }
        when (api.responseCode) {
          200 -> JSONObject(api.inputStream.bufferedReader().use { it.readText() })
          429, in 500..599 -> return Result.retry()
          else -> return Result.success()
        }
      } finally {
        api.disconnect()
      }
      if (result.optBoolean("retry")) return Result.retry()
      if (result.optBoolean("notify") && active() && !quiet()) {
        val open = PendingIntent.getActivity(context, 0, Intent(context, MainActivity::class.java),
          PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val note = NotificationCompat.Builder(context, TAG)
          .setSmallIcon(android.R.drawable.ic_popup_reminder)
          .setContentTitle("Task Thread")
          .setContentText("A follow-up is due. Open Agreements to review it.")
          .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
          .setContentIntent(open).setAutoCancel(true).build()
        manager.notify(rule, 1, note)
      }
      Result.success()
    } catch (_: Exception) {
      // A lost server reply cannot release another notification for a claimed rule.
      Result.retry()
    }
  }
}
