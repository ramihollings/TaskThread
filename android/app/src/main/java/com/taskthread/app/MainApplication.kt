package com.taskthread.app

import android.app.Application
import android.system.Os
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeHost
import com.facebook.react.ReactPackage
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.load
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.facebook.react.defaults.DefaultReactNativeHost
import com.facebook.react.soloader.OpenSourceMergedSoMapping
import com.facebook.soloader.SoLoader
import com.taskthread.app.KeepAwakePackage
import com.taskthread.app.audio.AudioNormalizerPackage
import com.taskthread.app.documents.DocumentExtractorPackage
import com.taskthread.app.documents.BoundedFilePackage
import com.taskthread.app.share.ShareInboxPackage
import com.taskthread.app.mail.MailboxPackage
import com.taskthread.app.HardwareInfoPackage
import com.taskthread.app.download.DownloadPackage
import com.taskthread.app.automation.AutomationPackage
import com.taskthread.app.firebase.FirebaseBridgePackage
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory

class MainApplication : Application(), ReactApplication {

  override val reactNativeHost: ReactNativeHost =
      object : DefaultReactNativeHost(this) {
        override fun getPackages(): List<ReactPackage> =
            PackageList(this).packages.apply {
              // Packages that cannot be autolinked yet can be added manually here, for example:
              // add(MyReactNativePackage())
              add(KeepAwakePackage())
              add(HardwareInfoPackage())
              add(AudioNormalizerPackage())
              add(DocumentExtractorPackage())
              add(BoundedFilePackage())
              add(ShareInboxPackage())
              add(InterestFeedPackage())
              add(KnowledgeVaultPackage())
              add(MailboxPackage())
              add(DownloadPackage())
              add(AutomationPackage())
              add(FirebaseBridgePackage())
            }

        override fun getJSMainModuleName(): String = "index"

        // Independent of BuildConfig.DEBUG: releaseE2e is `debuggable=true`
        // for `adb run-as` but must still load the baked bundle, not from
        // a locally-running Metro server.
        override fun getUseDeveloperSupport(): Boolean = BuildConfig.USE_DEV_SUPPORT

        override val isNewArchEnabled: Boolean = BuildConfig.IS_NEW_ARCHITECTURE_ENABLED
        override val isHermesEnabled: Boolean = BuildConfig.IS_HERMES_ENABLED
      }

  override val reactHost: ReactHost
    get() = getDefaultReactHost(applicationContext, reactNativeHost)

  override fun onCreate() {
    super.onCreate()
    // A killed process cannot run the usual editor cleanup. Only remove
    // snapshots owned by the previous process, never a picker source.
    val snapshots = java.io.File(cacheDir, "evidence")
    if (snapshots.isDirectory) {
      val started = System.currentTimeMillis()
      kotlin.concurrent.thread(name = "EvidenceCleanup") {
        val snapshot = Regex("[0-9a-f-]{36}[.](mp4|image)")
        snapshots.listFiles()?.filter { snapshot.matches(it.name) && it.lastModified() < started }
          ?.forEach { it.delete() }
      }
    }
    initFirebaseAppCheck()
    // Enable Adreno large buffer support on Qualcomm A7X/A8X GPUs.
    // The OpenCL backend in llama.rn self-gates on GPU family and the
    // cl_qcom_large_buffer extension — this is a no-op on non-Adreno devices.
    // Must be set before SoLoader.init so the native library picks it up.
    // See: https://github.com/ggml-org/llama.cpp/pull/20997
    Os.setenv("LM_GGML_OPENCL_ADRENO_USE_LARGE_BUFFER", "1", true)
    SoLoader.init(this, OpenSourceMergedSoMapping)
    if (BuildConfig.IS_NEW_ARCHITECTURE_ENABLED) {
      // If you opted-in for the New Architecture, we load the native entry point for this app.
      load()
    }
  }

  private fun initFirebaseAppCheck() {
    try {
      if (FirebaseApp.getApps(this).isEmpty()) {
        return
      }
      val app = FirebaseApp.getInstance()
      if (BuildConfig.DEBUG && BuildConfig.APP_CHECK_DEBUG_TOKEN.isNotBlank()) {
        val prefsName = "com.google.firebase.appcheck.debug.store.${app.persistenceKey}"
        getSharedPreferences(prefsName, MODE_PRIVATE)
          .edit()
          .putString("com.google.firebase.appcheck.debug.DEBUG_SECRET", BuildConfig.APP_CHECK_DEBUG_TOKEN)
          .apply()
      }
      val appCheck = FirebaseAppCheck.getInstance()
      appCheck.installAppCheckProviderFactory(
        if (BuildConfig.DEBUG) {
          DebugAppCheckProviderFactory.getInstance()
        } else {
          PlayIntegrityAppCheckProviderFactory.getInstance()
        }
      )
    } catch (_: Throwable) {
      // Guarded so offline/test builds without google-services.json never crash on startup.
    }
  }
}
