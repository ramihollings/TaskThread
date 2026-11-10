package com.taskthread.app.automation

import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.taskthread.app.specs.NativeAutomationSpec

/**
 * TurboModule bridge for the automation native layer (codegen spec:
 * src/specs/NativeAutomation.ts, module name "AutomationModule").
 *
 * All work delegates to [TaskThreadAutomationService]; the module holds no UI state
 * and never touches accessibility nodes directly.
 *
 * GATING NOTE (Lane B): this native layer is shared by Lane A (Routines, prod-safe)
 * and Lane B (autonomous phone agent, sideload-only). The Play-build gate lives in
 * JS — Lane B code paths must never ship in the Play build. Nothing here enables
 * Lane B on its own; do not add autonomous-loop triggers to this module.
 *
 * Android 17 Advanced Protection: when enabled, the OS can revoke accessibility
 * access for apps not verified as accessibility tools. In that state
 * isServiceEnabled() may return true while events/actions are silently blocked.
 * Callers should surface guidance (see the settings launcher below) when actions
 * start failing despite the service reporting enabled.
 */
@ReactModule(name = NativeAutomationSpec.NAME)
class AutomationModule(reactContext: ReactApplicationContext) :
    NativeAutomationSpec(reactContext) {

  private val io = java.util.concurrent.Executors.newCachedThreadPool()

  override fun isServiceEnabled(promise: Promise) {
    try {
      val flat = Settings.Secure.getString(
        reactApplicationContext.contentResolver,
        Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
      ) ?: ""
      val component = ComponentName(
        reactApplicationContext,
        TaskThreadAutomationService::class.java
      )
      // Settings may store either the short ("pkg/.Cls") or the full
      // ("pkg/pkg.Cls") form depending on OEM / how it was enabled, and the
      // two differ for the prod applicationId. Accept both, and treat a live
      // connected service instance as authoritative.
      val accepted = setOf(component.flattenToShortString(), component.flattenToString())
      val enabled = TaskThreadAutomationService.instance != null ||
        flat.split(":").any { entry -> accepted.any { it.equals(entry.trim(), ignoreCase = true) } }
      promise.resolve(enabled)
    } catch (e: Exception) {
      promise.reject("E_SERVICE_CHECK", "Failed to query accessibility services: ${e.message}", e)
    }
  }

  override fun openAccessibilitySettings() {
    val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    reactApplicationContext.startActivity(intent)
  }

  override fun getScreenState(promise: Promise) {
    val service = TaskThreadAutomationService.instance
    if (service == null) {
      promise.reject("E_SERVICE_DISABLED", "TaskThreadAutomationService is not enabled")
      return
    }
    io.execute {
      try {
        promise.resolve(service.snapshotScreenState().toString())
      } catch (e: Exception) {
        promise.reject("E_SNAPSHOT", "Failed to snapshot screen state: ${e.message}", e)
      }
    }
  }

  override fun performAction(actionJson: String, promise: Promise) {
    val service = TaskThreadAutomationService.instance
    if (service == null) {
      promise.reject("E_SERVICE_DISABLED", "TaskThreadAutomationService is not enabled")
      return
    }
    io.execute {
      try {
        promise.resolve(service.executeAction(actionJson).toString())
      } catch (e: Exception) {
        promise.reject("E_ACTION", "Failed to execute action: ${e.message}", e)
      }
    }
  }

  override fun openApp(packageName: String, promise: Promise) {
    val service = TaskThreadAutomationService.instance
    if (service == null) {
      promise.reject("E_SERVICE_DISABLED", "TaskThreadAutomationService is not enabled")
      return
    }
    io.execute {
      try {
        promise.resolve(service.openApp(packageName))
      } catch (e: Exception) {
        promise.reject("E_OPEN_APP", "Failed to open app: ${e.message}", e)
      }
    }
  }

  override fun startRecording() {
    TaskThreadAutomationService.instance?.startRecording()
  }

  override fun stopRecording(promise: Promise) {
    val service = TaskThreadAutomationService.instance
    if (service == null) {
      promise.reject("E_SERVICE_DISABLED", "TaskThreadAutomationService is not enabled")
      return
    }
    io.execute {
      try {
        promise.resolve(service.stopRecording().toString())
      } catch (e: Exception) {
        promise.reject("E_RECORDING", "Failed to stop recording: ${e.message}", e)
      }
    }
  }

  override fun takeScreenshot(promise: Promise) {
    val service = TaskThreadAutomationService.instance
    if (service == null) {
      promise.reject("E_SERVICE_DISABLED", "TaskThreadAutomationService is not enabled")
      return
    }
    try {
      service.takeScreenshotAsync { base64 ->
        // Resolves to base64 PNG or null when unavailable (pre-API 30, blocked, failure).
        promise.resolve(base64)
      }
    } catch (e: Exception) {
      promise.reject("E_SCREENSHOT", "Failed to take screenshot: ${e.message}", e)
    }
  }
}
