package com.taskthread.app.automation

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Base64
import android.view.Display
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.ArrayDeque
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * AccessibilityService backing the AutomationModule TurboModule.
 *
 * This is the SHARED native foundation for both automation lanes:
 *  - Lane A (Task Thread Routines, prod-safe): deterministic replay of human-defined routines.
 *  - Lane B (autonomous phone agent): observe-act loop.
 * The Play-build gating between lanes happens in JS; this native layer is lane-agnostic
 * and MUST NEVER be used as the mechanism to enable Lane B in a Play build — see the
 * gating note in AutomationModule and the JS-side kill switch.
 *
 * KNOWN LIMITATION — Android 17 Advanced Protection: when Advanced Protection is enabled,
 * the OS revokes accessibility access for apps that are not verified accessibility tools.
 * In that state isServiceEnabled() may still report true while the OS silently delivers
 * no events and drops actions. The module surfaces guidance pointing the user at this.
 *
 * PRIVACY: password text is NEVER recorded, logged, or included in snapshots. Recorded
 * text events are always emitted as "***", even for non-password fields, and password
 * node text is nulled in screen-state JSON (the `password: true` flag is preserved so
 * callers can require explicit user confirmation).
 */
class TaskThreadAutomationService : AccessibilityService() {

  companion object {
    /** Static hook so AutomationModule can delegate without binding. */
    @Volatile
    var instance: TaskThreadAutomationService? = null
      private set

    private const val MAX_SNAPSHOT_NODES = 500
    private const val MAX_TRAVERSAL_NODES = 2000
    private const val MAX_RECORDED_EVENTS = 200
    private const val SCROLL_RECORD_THROTTLE_MS = 1000L
    private const val GESTURE_TIMEOUT_MS = 3000L
    private const val MAX_WAIT_MS = 10000L

    fun isInteractiveNode(node: AccessibilityNodeInfo): Boolean =
      node.isClickable || node.isLongClickable || node.isScrollable ||
        node.isCheckable || node.isFocusable
  }

  // ---- Recording state ----
  private val recordLock = Any()
  private var recording = false
  private var recordStartMs = 0L
  private var lastScrollRecordMs = 0L
  private val recordBuffer = ArrayDeque<JSONObject>()

  override fun onServiceConnected() {
    instance = this
  }

  override fun onUnbind(intent: Intent?): Boolean {
    if (instance === this) instance = null
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    if (instance === this) instance = null
    super.onDestroy()
  }

  override fun onInterrupt() {
    // Nothing to clean up.
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent) {
    captureRecordingEvent(event)
  }

  // ---------------------------------------------------------------------------
  // Screen state
  // ---------------------------------------------------------------------------

  /** Serializes the current node tree to ScreenState JSON per the bridge contract. */
  fun snapshotScreenState(): JSONObject {
    val out = JSONObject()
    val root = rootInActiveWindow
    if (root == null) {
      out.put("packageName", JSONObject.NULL)
      out.put("activityName", JSONObject.NULL)
      out.put("timestamp", System.currentTimeMillis())
      out.put("nodes", JSONArray())
      return out
    }
    out.put("packageName", root.packageName?.toString() ?: JSONObject.NULL)
    out.put("activityName", root.className?.toString() ?: JSONObject.NULL)
    out.put("timestamp", System.currentTimeMillis())

    val all = collectNodes(root)
    root.recycle()

    // Prefer interactive nodes when over the cap. Root (traversal index 0) is always first.
    val ordered = orderPreferringInteractive(all)

    val nodes = JSONArray()
    ordered.forEachIndexed { index, dump ->
      nodes.put(dump.toJson(index))
    }
    out.put("nodes", nodes)
    return out
  }

  /**
   * Orders dumps for emission: traversal order, but when over the cap the root stays
   * first and interactive nodes come before filler nodes. The same ordering is used
   * by liveNodesOrdered() so snapshot ids always resolve to the same node.
   */
  private fun <T> orderPreferringInteractive(
    all: List<T>,
    interactive: (T) -> Boolean
  ): List<T> {
    if (all.size <= MAX_SNAPSHOT_NODES) return all
    val head = all.first()
    val rest = all.drop(1)
    return listOf(head) +
      (rest.filter(interactive) + rest.filter { !interactive(it) })
        .take(MAX_SNAPSHOT_NODES - 1)
  }

  private fun orderPreferringInteractive(all: List<NodeDump>): List<NodeDump> =
    orderPreferringInteractive(all) { it.interactive }

  /** Depth-first traversal assigning ids in traversal order (root = 0). */
  private fun collectNodes(root: AccessibilityNodeInfo): List<NodeDump> {
    val result = ArrayList<NodeDump>(512)
    val stack = ArrayDeque<AccessibilityNodeInfo>()
    stack.addLast(root)
    while (stack.isNotEmpty() && result.size < MAX_TRAVERSAL_NODES) {
      val node = stack.removeLast()
      result.add(NodeDump.from(node))
      // Push children in reverse so the first child is visited first.
      for (i in node.childCount - 1 downTo 0) {
        val child = node.getChild(i)
        if (child != null) stack.addLast(child)
      }
      if (node !== root) node.recycle()
    }
    return result
  }

  private data class NodeDump(
    val className: String?,
    val text: String?,
    val contentDesc: String?,
    val viewId: String?,
    val bounds: Rect,
    val clickable: Boolean,
    val scrollable: Boolean,
    val checkable: Boolean,
    val enabled: Boolean,
    val password: Boolean,
    val focused: Boolean,
    val interactive: Boolean
  ) {
    fun toJson(id: Int): JSONObject {
      val boundsJson = JSONObject()
        .put("l", bounds.left)
        .put("t", bounds.top)
        .put("r", bounds.right)
        .put("b", bounds.bottom)
      return JSONObject()
        .put("id", id)
        .put("className", className ?: JSONObject.NULL)
        // Password text is never exposed: emit null with the flag set.
        .put("text", if (password) JSONObject.NULL else text ?: JSONObject.NULL)
        .put("contentDesc", contentDesc ?: JSONObject.NULL)
        .put("viewId", viewId ?: JSONObject.NULL)
        .put("bounds", boundsJson)
        .put("clickable", clickable)
        .put("scrollable", scrollable)
        .put("checkable", checkable)
        .put("enabled", enabled)
        .put("password", password)
        .put("focused", focused)
    }

    companion object {
      fun from(node: AccessibilityNodeInfo): NodeDump {
        val bounds = Rect()
        node.getBoundsInScreen(bounds)
        val password = node.isPassword
        val interactive = node.isClickable || node.isLongClickable || node.isScrollable ||
          node.isCheckable || node.isFocusable
        return NodeDump(
          className = node.className?.toString(),
          // Never retain raw password text, even transiently in the dump.
          text = if (password) null else node.text?.toString(),
          contentDesc = node.contentDescription?.toString(),
          viewId = node.viewIdResourceName,
          bounds = bounds,
          clickable = node.isClickable,
          scrollable = node.isScrollable,
          checkable = node.isCheckable,
          enabled = node.isEnabled,
          password = password,
          focused = node.isFocused,
          interactive = interactive
        )
      }
    }
  }

  /**
   * Resolves a snapshot id to a live node, using the exact same traversal + filtering
   * order as snapshotScreenState(). Caller must recycle the returned node.
   */
  private fun findNodeById(nodeId: Int): AccessibilityNodeInfo? {
    if (nodeId < 0) return null
    val root = rootInActiveWindow ?: return null
    val all = ArrayList<AccessibilityNodeInfo>(512)
    val stack = ArrayDeque<AccessibilityNodeInfo>()
    stack.addLast(root)
    while (stack.isNotEmpty() && all.size < MAX_TRAVERSAL_NODES) {
      val node = stack.removeLast()
      all.add(node)
      for (i in node.childCount - 1 downTo 0) {
        val child = node.getChild(i)
        if (child != null) stack.addLast(child)
      }
    }
    val ordered = orderPreferringInteractive(all) { isInteractiveNode(it) }
    // Recycle everything except the requested node; caller recycles that one.
    ordered.forEachIndexed { index, node ->
      if (index != nodeId) node.recycle()
    }
    all.filter { it !in ordered }.forEach { it.recycle() }
    return ordered.getOrNull(nodeId)
  }

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------

  /** Executes one Action JSON; returns ActionResult JSON. Safe to call off the main thread. */
  fun executeAction(actionJson: String): JSONObject {
    return try {
      val action = JSONObject(actionJson)
      when (action.optString("type")) {
        "tap_node" -> tapNode(action.optInt("nodeId", -1))
        "tap_xy" -> tapXy(action.optInt("x", -1), action.optInt("y", -1))
        "set_text" -> setText(action.optInt("nodeId", -1), action.optString("text", ""))
        "scroll" -> scroll(
          if (action.has("nodeId")) action.optInt("nodeId") else null,
          action.optString("direction", "forward")
        )
        "back" -> globalAction(GLOBAL_ACTION_BACK, "back")
        "home" -> globalAction(GLOBAL_ACTION_HOME, "home")
        "recents" -> globalAction(GLOBAL_ACTION_RECENTS, "recents")
        "wait" -> {
          val ms = action.optLong("ms", 0).coerceIn(0, MAX_WAIT_MS)
          try {
            Thread.sleep(ms)
            ok()
          } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
            err("wait interrupted")
          }
        }
        "open_app" -> {
          val launched = openApp(action.optString("packageName", ""))
          if (launched) ok() else err("open_app failed: package not found or launch blocked")
        }
        else -> err("unknown action type: ${action.optString("type")}")
      }
    } catch (e: Exception) {
      err("invalid action JSON: ${e.message}")
    }
  }

  private fun ok(): JSONObject = JSONObject().put("ok", true)

  private fun err(reason: String): JSONObject =
    JSONObject().put("ok", false).put("error", reason)

  private fun tapNode(nodeId: Int): JSONObject {
    if (nodeId < 0) return err("tap_node: missing nodeId")
    val node = findNodeById(nodeId) ?: return err("tap_node: node $nodeId not found")
    return try {
      if (node.performAction(AccessibilityNodeInfo.ACTION_CLICK)) ok()
      else err("tap_node: ACTION_CLICK returned false (target may block accessibility)")
    } finally {
      node.recycle()
    }
  }

  private fun tapXy(x: Int, y: Int): JSONObject {
    if (x < 0 || y < 0) return err("tap_xy: missing x/y")
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
      return err("tap_xy: dispatchGesture requires API 24+")
    }
    val path = Path().apply { moveTo(x.toFloat(), y.toFloat()) }
    val stroke = GestureDescription.StrokeDescription(path, 0, 50)
    val gesture = GestureDescription.Builder().addStroke(stroke).build()
    val latch = CountDownLatch(1)
    val result = BooleanArray(1)
    val dispatched = dispatchGesture(
      gesture,
      object : GestureResultCallback() {
        override fun onCompleted(gestureDescription: GestureDescription?) {
          result[0] = true
          latch.countDown()
        }

        override fun onCancelled(gestureDescription: GestureDescription?) {
          result[0] = false
          latch.countDown()
        }
      },
      null
    )
    if (!dispatched) return err("tap_xy: dispatchGesture rejected")
    return try {
      latch.await(GESTURE_TIMEOUT_MS, TimeUnit.MILLISECONDS)
      if (result[0]) ok() else err("tap_xy: gesture cancelled or timed out")
    } catch (e: InterruptedException) {
      Thread.currentThread().interrupt()
      err("tap_xy interrupted")
    }
  }

  private fun setText(nodeId: Int, text: String): JSONObject {
    if (nodeId < 0) return err("set_text: missing nodeId")
    val node = findNodeById(nodeId) ?: return err("set_text: node $nodeId not found")
    return try {
      node.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
      val args = Bundle()
      args.putCharSequence(
        AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text
      )
      if (node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) ok()
      else err("set_text: ACTION_SET_TEXT returned false (target may block accessibility)")
    } finally {
      node.recycle()
    }
  }

  private fun scroll(nodeId: Int?, direction: String): JSONObject {
    val scrollAction = if (direction == "backward") {
      AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
    } else {
      AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
    }
    val node: AccessibilityNodeInfo = if (nodeId == null) {
      rootInActiveWindow ?: return err("scroll: no active window")
    } else {
      if (nodeId < 0) return err("scroll: invalid nodeId")
      findNodeById(nodeId) ?: return err("scroll: node $nodeId not found")
    }
    return try {
      if (node.performAction(scrollAction)) ok()
      else err("scroll: scroll action returned false (nothing to scroll or blocked)")
    } finally {
      node.recycle()
    }
  }

  private fun globalAction(action: Int, name: String): JSONObject {
    return if (performGlobalAction(action)) ok()
    else err("$name: performGlobalAction returned false")
  }

  /** Launches the package's main activity. Returns false when not found or blocked. */
  fun openApp(packageName: String): Boolean {
    if (packageName.isBlank()) return false
    return try {
      val intent = packageManager.getLaunchIntentForPackage(packageName) ?: return false
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      startActivity(intent)
      true
    } catch (e: Exception) {
      false
    }
  }

  // ---------------------------------------------------------------------------
  // Screenshot (best-effort, API 30+)
  // ---------------------------------------------------------------------------

  /** Best-effort screenshot; callback receives base64 PNG or null when unavailable. */
  fun takeScreenshotAsync(callback: (String?) -> Unit) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
      callback(null)
      return
    }
    try {
      takeScreenshot(
        Display.DEFAULT_DISPLAY,
        mainExecutor,
        object : TakeScreenshotCallback {
          override fun onSuccess(screenshot: ScreenshotResult) {
            callback(screenshotToBase64(screenshot))
          }

          override fun onFailure(errorCode: Int) {
            callback(null)
          }
        }
      )
    } catch (e: Exception) {
      callback(null)
    }
  }

  private fun screenshotToBase64(screenshot: ScreenshotResult): String? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    val hwBuffer = screenshot.hardwareBuffer ?: return null
    return try {
      val bitmap = Bitmap.wrapHardwareBuffer(hwBuffer, screenshot.colorSpace) ?: return null
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      bitmap.recycle()
      Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } catch (e: Exception) {
      null
    } finally {
      hwBuffer.close()
    }
  }

  // ---------------------------------------------------------------------------
  // Recording
  // ---------------------------------------------------------------------------

  fun startRecording() {
    synchronized(recordLock) {
      recording = true
      recordStartMs = SystemClock.uptimeMillis()
      recordBuffer.clear()
      lastScrollRecordMs = 0L
    }
  }

  fun stopRecording(): JSONArray {
    synchronized(recordLock) {
      recording = false
      return JSONArray(recordBuffer.toList())
    }
  }

  private fun pushRecordingEvent(event: JSONObject) {
    synchronized(recordLock) {
      if (!recording) return
      if (recordBuffer.size >= MAX_RECORDED_EVENTS) recordBuffer.removeFirst()
      recordBuffer.addLast(event)
    }
  }

  private fun isRecording(): Boolean = synchronized(recordLock) { recording }

  /**
   * Captures compact user-gesture events. Raw text is NEVER recorded: text events are
   * always emitted as "***", and node labels avoid password content.
   */
  private fun captureRecordingEvent(event: AccessibilityEvent) {
    if (!isRecording()) return
    val now = SystemClock.uptimeMillis()
    val elapsed = now - synchronized(recordLock) { recordStartMs }
    when (event.eventType) {
      AccessibilityEvent.TYPE_VIEW_CLICKED -> {
        val src = event.source ?: return
        val nodeId = matchSnapshotId(src)
        val label = safeLabel(src)
        src.recycle()
        val e = JSONObject()
          .put("t", elapsed)
          .put("type", "tap_node")
          .put("nodeId", nodeId)
        if (label != null) e.put("label", label)
        pushRecordingEvent(e)
      }
      AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED -> {
        val src = event.source ?: return
        val nodeId = matchSnapshotId(src)
        src.recycle()
        // Password text (and all other text) is never recorded: placeholder only.
        pushRecordingEvent(
          JSONObject()
            .put("t", elapsed)
            .put("type", "set_text")
            .put("nodeId", nodeId)
            .put("text", "***")
        )
      }
      AccessibilityEvent.TYPE_VIEW_SCROLLED -> {
        val shouldRecord = synchronized(recordLock) {
          if (now - lastScrollRecordMs < SCROLL_RECORD_THROTTLE_MS) false
          else {
            lastScrollRecordMs = now
            true
          }
        }
        if (!shouldRecord) return // drop redundant scroll spam
        val src = event.source ?: return
        val nodeId = matchSnapshotId(src)
        src.recycle()
        pushRecordingEvent(
          JSONObject()
            .put("t", elapsed)
            .put("type", "scroll")
            .put("nodeId", nodeId)
            .put("direction", "forward")
        )
      }
    }
  }

  /**
   * Label for a recorded event. Password nodes never get a label; other nodes get a
   * short hint (<=80 chars) for identification, matching the bridge contract's
   * `label` field. Full text content is never recorded (set_text events use "***").
   */
  private fun safeLabel(node: AccessibilityNodeInfo): String? {
    if (node.isPassword) return null
    val raw = node.text?.toString() ?: node.contentDescription?.toString()
      ?: node.className?.toString()
    return raw?.take(80)
  }

  /**
   * Best-effort match of a live event node to the current snapshot, returning the
   * snapshot id (or -1). Matches on structural identity (class, view id, bounds,
   * content description) — never on raw text, so password content can't leak.
   */
  private fun matchSnapshotId(src: AccessibilityNodeInfo): Int {
    val root = rootInActiveWindow ?: return -1
    val candidates = collectNodes(root)
    root.recycle()
    val srcBounds = Rect()
    src.getBoundsInScreen(srcBounds)
    val srcClass = src.className?.toString()
    val srcViewId = src.viewIdResourceName
    val srcDesc = src.contentDescription?.toString()
    val match = candidates.indexOfFirst { c ->
      c.className == srcClass &&
        c.viewId == srcViewId &&
        c.bounds == srcBounds &&
        c.contentDesc == srcDesc
    }
    return match
  }
}
