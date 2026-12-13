package com.taskthread.app

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.ReactApplication
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.facebook.react.uimanager.DisplayMetricsHolder
import androidx.core.view.WindowCompat   // for edge-to-edge pre API 35
import android.content.Intent
import android.net.Uri
import android.content.res.Configuration
import android.os.Bundle
import com.taskthread.app.share.ShareInbox

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   *
   * MUST equal `name` in app.json ("TaskThread"), which index.js passes to
   * AppRegistry.registerComponent. Using `displayName` ("Task Thread") here
   * makes RN throw `"Task Thread" has not been registered` on every launch.
   */
  override fun getMainComponentName(): String = "TaskThread"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  override fun onCreate(savedInstanceState: Bundle?) {
      // Prevent react-native-screens from restoring fragments after process death
      // This fixes the "Screen fragments should never be restored" crash
      // See: https://github.com/software-mansion/react-native-screens/issues/17
      // and https://github.com/software-mansion/react-native-screens?tab=readme-ov-file#android
      normalizeAssistantLaunch(intent)
      super.onCreate(null)
      ShareInbox.accept(this, intent)

      fixExternalDisplayDensity()

      WindowCompat.enableEdgeToEdge(window)  // enable E2E pre-Android 15
    // Optional: fully transparent nav bar (can reduce contrast on 3-button nav)
    // window.isNavigationBarContrastEnforced = false
  }

  // Forward only a fixed visual cue. Never pass notification contents to JS
  // or start the microphone from another app's intent.
  private fun normalizeAssistantLaunch(launch: Intent?) {
      if (launch == null || launch.data != null) return
      val path = when {
          launch.action == Intent.ACTION_VOICE_COMMAND -> "widget/voice"
          launch.action == Intent.ACTION_MAIN && launch.hasExtra("google.message_id") -> "notification/open"
          else -> return
      }
      launch.action = Intent.ACTION_VIEW
      launch.data = Uri.parse("taskthread://$path")
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
      super.onConfigurationChanged(newConfig)
      fixExternalDisplayDensity()
  }

  /**
   * Forward warm-launch deep-link intents to React Native. Under
   * launchMode="singleTask" the OS reuses this activity instance, so without
   * setIntent(intent) RN's Linking 'url' event never fires for the hub/run
   * deep link.
   */
  override fun onNewIntent(intent: Intent) {
      normalizeAssistantLaunch(intent)
      super.onNewIntent(intent)
      setIntent(intent)
      ShareInbox.accept(this, intent)
  }

  /**
   * Fix display density for external displays (Samsung DeX, Pixel Desktop Mode).
   *
   * RN's DisplayMetricsHolder.initDisplayMetrics() sets screenDisplayMetrics via
   * wm.defaultDisplay.getRealMetrics(), which always reads from the phone display
   * (e.g. 420dpi). PixelUtil uses screenDisplayMetrics for all dp-to-px conversions,
   * causing everything to render ~4x too large on a lower-density external monitor.
   *
   * windowDisplayMetrics (from Application context) has the correct density, so we
   * copy it over. This runs in onCreate and onConfigurationChanged because RN
   * re-initializes metrics on orientation/resize changes.
   */
  private fun fixExternalDisplayDensity() {
      try {
          DisplayMetricsHolder.initDisplayMetricsIfNotInitialized(this)
          val screenMetrics = DisplayMetricsHolder.getScreenDisplayMetrics()
          val windowMetrics = DisplayMetricsHolder.getWindowDisplayMetrics()
          if (screenMetrics.densityDpi != windowMetrics.densityDpi) {
              screenMetrics.densityDpi = windowMetrics.densityDpi
              screenMetrics.density = windowMetrics.density
              screenMetrics.scaledDensity = windowMetrics.scaledDensity
          }
      } catch (_: Exception) {
          // DisplayMetricsHolder not yet initialized — normal on phone display
      }
  }
}
