package com.taskthread.app.firebase

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.os.Bundle
import android.text.format.DateFormat
import java.util.Calendar
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.ai.FirebaseAI
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.content
import com.google.firebase.analytics.FirebaseAnalytics
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.UserProfileChangeRequest
import com.google.firebase.crashlytics.FirebaseCrashlytics
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import com.google.firebase.remoteconfig.FirebaseRemoteConfig
import com.google.firebase.remoteconfig.FirebaseRemoteConfigSettings
import com.taskthread.app.BuildConfig
import com.taskthread.app.R
import com.taskthread.app.specs.NativeFirebaseBridgeSpec
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject

/**
 * First-party Native Firebase Bridge for Task Thread.
 *
 * Bridges Firebase Auth, Cloud Firestore, Firebase AI Logic (Gemini 4),
 * Firebase Remote Config, Firebase Crashlytics, and Google Analytics for Firebase.
 *
 * PRIVACY INVARIANT:
 * Telemetry (Crashlytics & Analytics) starts disabled in AndroidManifest.xml and
 * in [telemetryEnabled] until JS explicitly enables it when PrivacyStore confirms
 * "Stay on this device" (`localOnly`) is turned off.
 */
@ReactModule(name = NativeFirebaseBridgeSpec.NAME)
class FirebaseBridgeModule(reactContext: ReactApplicationContext) :
    NativeFirebaseBridgeSpec(reactContext) {

  private val io = Executors.newCachedThreadPool()

  @Volatile
  private var telemetryEnabled: Boolean = false

  private fun isFirebaseInitialized(): Boolean {
    return try {
      FirebaseApp.getApps(reactApplicationContext).isNotEmpty()
    } catch (_: Throwable) {
      false
    }
  }

  private fun requireInitialized(promise: Promise): Boolean {
    if (!isFirebaseInitialized()) {
      promise.reject(
        "E_FIREBASE_UNCONFIGURED",
        "FirebaseApp is not initialized on this build (missing google-services.json)."
      )
      return false
    }
    return true
  }

  private fun serializeUser(user: FirebaseUser, fallbackProvider: String): String {
    val provider = when {
      user.isAnonymous -> "anonymous"
      user.providerData.any { it.providerId == "google.com" } -> "google"
      user.providerData.any { it.providerId == "phone" } -> "phone"
      user.providerData.any { it.providerId == "github.com" } -> "github"
      user.providerData.any { it.providerId == "password" } -> "password"
      else -> fallbackProvider
    }
    return JSONObject().apply {
      put("uid", user.uid)
      put("email", user.email ?: JSONObject.NULL)
      put("phoneNumber", user.phoneNumber ?: JSONObject.NULL)
      put("displayName", user.displayName ?: JSONObject.NULL)
      put("photoURL", user.photoUrl?.toString() ?: JSONObject.NULL)
      put("emailVerified", user.isEmailVerified)
      put("provider", provider)
    }.toString()
  }

  override fun getStatusJson(promise: Promise) {
    io.execute {
      try {
        val initialized = isFirebaseInitialized()
        val json = JSONObject().apply {
          put("available", true)
          put("initialized", initialized)
          put("telemetryEnabled", telemetryEnabled)
          put("appCheckMode", if (BuildConfig.DEBUG) "debug" else "play_integrity")
          if (initialized) {
            val app = FirebaseApp.getInstance()
            put("projectId", app.options.projectId ?: "")
            put("applicationId", app.options.applicationId ?: "")
            val currentUser = FirebaseAuth.getInstance().currentUser
            if (currentUser != null) {
              put("currentUser", JSONObject(serializeUser(currentUser, "anonymous")))
            } else {
              put("currentUser", JSONObject.NULL)
            }
          } else {
            put("projectId", "")
            put("currentUser", JSONObject.NULL)
          }
        }
        promise.resolve(json.toString())
      } catch (e: Exception) {
        promise.reject("E_FIREBASE_STATUS", e.message ?: "Failed to inspect Firebase status", e)
      }
    }
  }

  // One-time user action. Collection stays disabled, including on the next boot.
  override fun hasCrashReports(promise: Promise) {
    if (!requireInitialized(promise)) return
    FirebaseCrashlytics.getInstance().checkForUnsentReports()
      .addOnSuccessListener { pending -> promise.resolve(pending) }
      .addOnFailureListener { error -> promise.reject("E_CRASH_CHECK", error) }
  }

  override fun handleCrashReports(send: Boolean, promise: Promise) {
    if (!requireInitialized(promise)) return
    val crashlytics = FirebaseCrashlytics.getInstance()
    if (send) crashlytics.sendUnsentReports() else crashlytics.deleteUnsentReports()
    promise.resolve(true)
  }

  override fun setTelemetryEnabled(enabled: Boolean, promise: Promise) {
    io.execute {
      telemetryEnabled = enabled
      if (isFirebaseInitialized()) {
        try {
          FirebaseCrashlytics.getInstance().setCrashlyticsCollectionEnabled(enabled)
          FirebaseAnalytics.getInstance(reactApplicationContext)
            .setAnalyticsCollectionEnabled(enabled)
        } catch (_: Throwable) {
          // Never fail startup if telemetry toggle encounters a restricted device profile.
        }
      }
      promise.resolve(enabled)
    }
  }

  override fun signInAnonymously(promise: Promise) {
    if (!requireInitialized(promise)) return
    io.execute {
      try {
        val result = Tasks.await(FirebaseAuth.getInstance().signInAnonymously(), 20, TimeUnit.SECONDS)
        val user = result.user ?: throw IllegalStateException("Anonymous sign-in returned null user")
        if (telemetryEnabled) {
          FirebaseCrashlytics.getInstance().setUserId(user.uid)
        }
        promise.resolve(serializeUser(user, "anonymous"))
      } catch (e: Exception) {
        promise.reject("E_AUTH_ANON", e.message ?: "Anonymous sign-in failed", e)
      }
    }
  }

  override fun signUpWithEmail(
    email: String,
    password: String,
    displayName: String,
    promise: Promise
  ) {
    if (!requireInitialized(promise)) return
    io.execute {
      try {
        val auth = FirebaseAuth.getInstance()
        val result = Tasks.await(
          auth.createUserWithEmailAndPassword(email.trim(), password),
          20,
          TimeUnit.SECONDS
        )
        val user = result.user ?: throw IllegalStateException("Email sign-up returned null user")
        if (displayName.isNotBlank()) {
          val profileUpdates = UserProfileChangeRequest.Builder()
            .setDisplayName(displayName.trim())
            .build()
          Tasks.await(user.updateProfile(profileUpdates), 10, TimeUnit.SECONDS)
        }
        if (telemetryEnabled) {
          FirebaseCrashlytics.getInstance().setUserId(user.uid)
        }
        promise.resolve(serializeUser(auth.currentUser ?: user, "password"))
      } catch (e: Exception) {
        promise.reject("E_AUTH_SIGNUP", e.message ?: "Email sign-up failed", e)
      }
    }
  }

  override fun signInWithEmail(email: String, password: String, promise: Promise) {
    if (!requireInitialized(promise)) return
    io.execute {
      try {
        val result = Tasks.await(
          FirebaseAuth.getInstance().signInWithEmailAndPassword(email.trim(), password),
          20,
          TimeUnit.SECONDS
        )
        val user = result.user ?: throw IllegalStateException("Email sign-in returned null user")
        if (telemetryEnabled) {
          FirebaseCrashlytics.getInstance().setUserId(user.uid)
        }
        promise.resolve(serializeUser(user, "password"))
      } catch (e: Exception) {
        promise.reject("E_AUTH_SIGNIN", e.message ?: "Email sign-in failed", e)
      }
    }
  }

  override fun signInWithGoogleIdToken(idToken: String, promise: Promise) {
    if (!requireInitialized(promise)) return
    io.execute {
      try {
        val credential = GoogleAuthProvider.getCredential(idToken, null)
        val result = Tasks.await(
          FirebaseAuth.getInstance().signInWithCredential(credential),
          20,
          TimeUnit.SECONDS
        )
        val user = result.user ?: throw IllegalStateException("Google sign-in returned null user")
        if (telemetryEnabled) {
          FirebaseCrashlytics.getInstance().setUserId(user.uid)
        }
        promise.resolve(serializeUser(user, "google"))
      } catch (e: Exception) {
        promise.reject("E_AUTH_GOOGLE", e.message ?: "Google credential sign-in failed", e)
      }
    }
  }

  override fun sendPasswordReset(email: String, promise: Promise) {
    if (!requireInitialized(promise)) return
    io.execute {
      try {
        Tasks.await(
          FirebaseAuth.getInstance().sendPasswordResetEmail(email.trim()),
          15,
          TimeUnit.SECONDS
        )
        promise.resolve(true)
      } catch (e: Exception) {
        promise.reject("E_AUTH_RESET", e.message ?: "Password reset failed", e)
      }
    }
  }

  override fun getIdToken(forceRefresh: Boolean, promise: Promise) {
    if (!isFirebaseInitialized()) {
      promise.resolve(null)
      return
    }
    io.execute {
      try {
        val user = FirebaseAuth.getInstance().currentUser
        if (user == null) {
          promise.resolve(null)
          return@execute
        }
        val tokenResult = Tasks.await(user.getIdToken(forceRefresh), 15, TimeUnit.SECONDS)
        promise.resolve(tokenResult.token)
      } catch (_: Exception) {
        promise.resolve(null)
      }
    }
  }

  override fun getAppCheckToken(forceRefresh: Boolean, promise: Promise) {
    if (!isFirebaseInitialized()) {
      promise.resolve(null)
      return
    }
    io.execute {
      try {
        val tokenResult = Tasks.await(
          FirebaseAppCheck.getInstance().getAppCheckToken(forceRefresh),
          10,
          TimeUnit.SECONDS
        )
        promise.resolve(tokenResult.token)
      } catch (_: Exception) {
        promise.resolve(null)
      }
    }
  }

  override fun pickAgreementTime(at: Double, promise: Promise) {
    val screen = reactApplicationContext.currentActivity
    if (screen == null) {
      promise.resolve(0.0)
      return
    }
    screen.runOnUiThread {
      val date = Calendar.getInstance().apply { timeInMillis = at.toLong() }
      DatePickerDialog(screen, { _, year, month, day ->
        TimePickerDialog(screen, { _, hour, minute ->
          date.clear()
          date.set(year, month, day, hour, minute)
          promise.resolve(date.timeInMillis.toDouble())
        }, date.get(Calendar.HOUR_OF_DAY), date.get(Calendar.MINUTE), DateFormat.is24HourFormat(screen))
          .apply { setOnCancelListener { promise.resolve(0.0) } }.show()
      }, date.get(Calendar.YEAR), date.get(Calendar.MONTH), date.get(Calendar.DAY_OF_MONTH))
        .apply {
          datePicker.minDate = System.currentTimeMillis()
          setOnCancelListener { promise.resolve(0.0) }
        }.show()
    }
  }

  override fun scheduleAgreementReminder(uid: String, id: String, rule: String, at: Double, promise: Promise) {
    io.execute {
      promise.resolve(runCatching {
        AgreementReminderWorker.schedule(reactApplicationContext, uid, id, rule, at.toLong())
      }.getOrDefault(false))
    }
  }

  override fun cancelAgreementReminder(rule: String, promise: Promise) {
    promise.resolve(runCatching {
      AgreementReminderWorker.cancel(reactApplicationContext, rule)
      true
    }.getOrDefault(false))
  }

  override fun signOut(promise: Promise) {
    if (!isFirebaseInitialized()) {
      promise.resolve(true)
      return
    }
    io.execute {
      try {
        FirebaseAuth.getInstance().signOut()
        runCatching { AgreementReminderWorker.cancel(reactApplicationContext, "") }
        promise.resolve(true)
      } catch (e: Exception) {
        promise.reject("E_AUTH_SIGNOUT", e.message ?: "Sign-out failed", e)
      }
    }
  }

  override fun firestoreSetDoc(
    collectionPath: String,
    docId: String,
    dataJson: String,
    promise: Promise
  ) {
    if (!requireInitialized(promise)) return
    io.execute {
      try {
        val map = jsonObjectToMap(JSONObject(dataJson))
        val db = FirebaseFirestore.getInstance()
        val ref = db.collection(collectionPath).document(docId)
        if (collectionPath.endsWith("/syncHeads")) {
          // Publish all parts and their revision atomically. Never queue an upload offline.
          val parts = map["parts"] as List<*>
          require(parts.size in 1..10)
          val revision = (map["revision"] as Number).toLong()
          Tasks.await(db.runTransaction { tx ->
            val head = tx.get(ref)
            check(revision == (head.getLong("revision") ?: 0L) + 1L) { "Revision changed" }
            val oldCount = (head.getLong("count") ?: 0L).toInt()
            require(oldCount in 0..10)
            tx.set(ref, mapOf("version" to 1, "revision" to revision, "count" to parts.size))
            val collection = ref.collection("parts")
            parts.forEachIndexed { i, data ->
              tx.set(collection.document(i.toString()), mapOf("revision" to revision, "data" to data))
            }
            for (i in parts.size until oldCount) tx.delete(collection.document(i.toString()))
            true
          }, 30, TimeUnit.SECONDS)
        } else if (collectionPath.endsWith("/handoff")) {
          // Transactions fail offline instead of queuing a sensitive upload for later.
          Tasks.await(db.runTransaction { tx ->
            val previous = tx.get(ref).getLong("revision") ?: 0L
            check((map["revision"] as? Number)?.toLong() == previous + 1L) {
              "Draft changed. Reload to review the latest version."
            }
            tx.set(ref, map)
            true
          }, 20, TimeUnit.SECONDS)
        } else {
          Tasks.await(ref.set(map, SetOptions.merge()), 20, TimeUnit.SECONDS)
        }
        promise.resolve(true)
      } catch (e: Exception) {
        promise.reject("E_FIRESTORE_SET", e.message ?: "Firestore write failed", e)
      }
    }
  }

  override fun firestoreGetDoc(collectionPath: String, docId: String, promise: Promise) {
    if (!requireInitialized(promise)) return
    io.execute {
      try {
        val snap = Tasks.await(
          FirebaseFirestore.getInstance()
            .collection(collectionPath)
            .document(docId)
            .get(),
          20,
          TimeUnit.SECONDS
        )
        if ((collectionPath.endsWith("/handoff") || collectionPath.contains("/syncHeads")) &&
            (snap.metadata.isFromCache || snap.metadata.hasPendingWrites())) {
          promise.reject("E_DRAFT_PENDING", "Reconnect to check the latest draft.")
          return@execute
        }
        // A cache hit cannot confirm that a background schedule was disabled.
        if ((collectionPath.endsWith("/wakes") || collectionPath.endsWith("/wakeResults")) &&
            (snap.metadata.isFromCache || snap.metadata.hasPendingWrites())) {
          promise.reject("E_SCHEDULE_PENDING", "Reconnect to confirm the schedule.")
          return@execute
        }
        if (!snap.exists() || snap.data == null) {
          promise.resolve(null)
          return@execute
        }
        promise.resolve(valueToJson(snap.data).toString())
      } catch (e: Exception) {
        promise.reject("E_FIRESTORE_GET", e.message ?: "Firestore read failed", e)
      }
    }
  }

  override fun firestoreDeleteDoc(collectionPath: String, docId: String, promise: Promise) {
    if (!requireInitialized(promise)) return
    io.execute {
      try {
        Tasks.await(
          FirebaseFirestore.getInstance()
            .collection(collectionPath)
            .document(docId)
            .delete(),
          20,
          TimeUnit.SECONDS
        )
        promise.resolve(true)
      } catch (e: Exception) {
        promise.reject("E_FIRESTORE_DELETE", e.message ?: "Firestore delete failed", e)
      }
    }
  }

  override fun fetchRemoteConfig(promise: Promise) {
    if (!requireInitialized(promise)) return
    io.execute {
      try {
        val rc = FirebaseRemoteConfig.getInstance()
        val settings = FirebaseRemoteConfigSettings.Builder()
          .setMinimumFetchIntervalInSeconds(if (BuildConfig.DEBUG) 30L else 3600L)
          .build()
        Tasks.await(rc.setConfigSettingsAsync(settings), 10, TimeUnit.SECONDS)
        Tasks.await(rc.setDefaultsAsync(R.xml.remote_config_defaults), 10, TimeUnit.SECONDS)
        val activated = try {
          Tasks.await(rc.fetchAndActivate(), 12, TimeUnit.SECONDS)
        } catch (_: Exception) {
          false
        }
        val payload = JSONObject().apply {
          put("activated", activated)
          put("gemini_primary_model", rc.getString("gemini_primary_model").ifBlank { "gemini-4-hydrogen" })
          put("gemini_fast_model", rc.getString("gemini_fast_model").ifBlank { "gemini-3.5-flash-lite" })
          put("hybrid_cloud_ai_enabled", rc.getBoolean("hybrid_cloud_ai_enabled"))
          put("featured_hub_pack_id", rc.getString("featured_hub_pack_id"))
          put("recommended_local_gguf", rc.getString("recommended_local_gguf"))
        }
        promise.resolve(payload.toString())
      } catch (e: Exception) {
        promise.reject("E_REMOTE_CONFIG", e.message ?: "Remote Config fetch failed", e)
      }
    }
  }

  override fun generateGeminiContent(
    modelName: String,
    systemInstruction: String,
    prompt: String,
    promise: Promise
  ) {
    if (!requireInitialized(promise)) return
    io.execute {
      try {
        val targetModel = modelName.trim().ifBlank { "gemini-4-hydrogen" }
        val ai = FirebaseAI.getInstance(
          FirebaseApp.getInstance(),
          GenerativeBackend.googleAI(),
          true
        )
        val model = if (systemInstruction.isNotBlank()) {
          val sysContent = content { text(systemInstruction.trim()) }
          ai.generativeModel(modelName = targetModel, systemInstruction = sysContent)
        } else {
          ai.generativeModel(modelName = targetModel)
        }
        val response = runBlocking {
          model.generateContent(prompt)
        }
        val result = JSONObject().apply {
          put("text", response.text ?: "")
          put("model", targetModel)
          put("source", "firebase-ai-logic-native")
        }
        promise.resolve(result.toString())
      } catch (e: Exception) {
        promise.reject("E_FIREBASE_AI", e.message ?: "Firebase AI Logic generation failed", e)
      }
    }
  }

  override fun logAnalyticsEvent(name: String, paramsJson: String) {
    if (!telemetryEnabled || !isFirebaseInitialized()) return
    io.execute {
      try {
        val safeName = name.trim().lowercase().replace(Regex("[^a-z0-9_]"), "_").take(40)
        if (safeName.isEmpty()) return@execute
        val bundle = Bundle()
        if (paramsJson.isNotBlank()) {
          val obj = JSONObject(paramsJson)
          val keys = obj.keys()
          while (keys.hasNext()) {
            val k = keys.next().replace(Regex("[^a-zA-Z0-9_]"), "_").take(40)
            when (val v = obj.opt(k)) {
              is Boolean -> bundle.putString(k, v.toString())
              is Int -> bundle.putLong(k, v.toLong())
              is Long -> bundle.putLong(k, v)
              is Double -> bundle.putDouble(k, v)
              is String -> bundle.putString(k, v.take(100))
            }
          }
        }
        FirebaseAnalytics.getInstance(reactApplicationContext).logEvent(safeName, bundle)
      } catch (_: Throwable) {
        // Ignore analytics serialization errors
      }
    }
  }

  override fun logScreenView(screenName: String) {
    if (!telemetryEnabled || !isFirebaseInitialized()) return
    io.execute {
      try {
        val bundle = Bundle().apply {
          putString(FirebaseAnalytics.Param.SCREEN_NAME, screenName.take(100))
          putString(FirebaseAnalytics.Param.SCREEN_CLASS, "ReactNavigation")
        }
        FirebaseAnalytics.getInstance(reactApplicationContext)
          .logEvent(FirebaseAnalytics.Event.SCREEN_VIEW, bundle)
      } catch (_: Throwable) {
        // Ignore screen logging errors
      }
    }
  }

  override fun recordNonFatalError(stage: String, message: String, stack: String) {
    if (!telemetryEnabled || !isFirebaseInitialized()) return
    io.execute {
      try {
        val crashlytics = FirebaseCrashlytics.getInstance()
        if (stage.isNotBlank()) {
          crashlytics.setCustomKey("startup_stage", stage.take(100))
        }
        if (stack.isNotBlank()) {
          crashlytics.log(stack.take(2000))
        }
        crashlytics.recordException(RuntimeException("[JS:$stage] ${message.take(500)}"))
      } catch (_: Throwable) {
        // Diagnostic must never throw
      }
    }
  }

  override fun setStartupStage(stage: String) {
    if (!telemetryEnabled || !isFirebaseInitialized()) return
    io.execute {
      try {
        val crashlytics = FirebaseCrashlytics.getInstance()
        crashlytics.setCustomKey("startup_stage", stage.take(100))
        crashlytics.log("stage:$stage")
      } catch (_: Throwable) {
        // Diagnostic must never throw
      }
    }
  }

  private fun jsonObjectToMap(obj: JSONObject): Map<String, Any?> {
    val map = LinkedHashMap<String, Any?>()
    val keys = obj.keys()
    while (keys.hasNext()) {
      val key = keys.next()
      val value = obj.opt(key)
      map[key] = when {
        value == null || value === JSONObject.NULL -> null
        value is JSONObject -> jsonObjectToMap(value)
        value is JSONArray -> jsonArrayToList(value)
        else -> value
      }
    }
    return map
  }

  private fun jsonArrayToList(arr: JSONArray): List<Any?> {
    val list = ArrayList<Any?>(arr.length())
    for (i in 0 until arr.length()) {
      val value = arr.opt(i)
      list.add(
        when {
          value == null || value === JSONObject.NULL -> null
          value is JSONObject -> jsonObjectToMap(value)
          value is JSONArray -> jsonArrayToList(value)
          else -> value
        }
      )
    }
    return list
  }

  private fun valueToJson(value: Any?): Any {
    return when (value) {
      null -> JSONObject.NULL
      is Map<*, *> -> {
        val obj = JSONObject()
        for ((k, v) in value) {
          if (k != null) {
            obj.put(k.toString(), valueToJson(v))
          }
        }
        obj
      }
      is Iterable<*> -> {
        val arr = JSONArray()
        for (item in value) {
          arr.put(valueToJson(item))
        }
        arr
      }
      is Number, is Boolean, is String -> value
      else -> value.toString()
    }
  }
}
