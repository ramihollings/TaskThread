package com.taskthread.app

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.module.annotations.ReactModule
import com.taskthread.app.specs.NativeLoopbackSpec
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketException
import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

/**
 * Loopback HTTP listener for the sideload-only OSS "Sign in with
 * ChatGPT" test (see src/api/providerConnect/ossLoopback.ts).
 *
 * Binds 127.0.0.1 ONLY on an ephemeral port — nothing is exposed
 * beyond the device's own loopback interface. Single-shot: the first
 * request to /auth/callback resolves the pending promise, serves a
 * minimal success page, and stops the listener. Other paths get a
 * 404 and keep waiting. No new native dependencies; a raw
 * ServerSocket suffices.
 */
@ReactModule(name = NativeLoopbackSpec.NAME)
class LoopbackModule(reactContext: ReactApplicationContext) :
    NativeLoopbackSpec(reactContext) {

  private val lock = Any()

  @Volatile
  private var serverSocket: ServerSocket? = null

  @Volatile
  private var pendingPromise: Promise? = null

  @Volatile
  private var timeoutFuture: ScheduledFuture<*>? = null

  private val executor = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "loopback-listener").apply { isDaemon = true }
  }
  private val scheduler = Executors.newSingleThreadScheduledExecutor { runnable ->
    Thread(runnable, "loopback-timeout").apply { isDaemon = true }
  }

  override fun getName(): String = NativeLoopbackSpec.NAME

  override fun startListener(promise: Promise) {
    synchronized(lock) {
      val existing = serverSocket
      if (existing != null && !existing.isClosed) {
        promise.resolve(existing.localPort)
        return
      }
      try {
        val socket = ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"))
        serverSocket = socket
        promise.resolve(socket.localPort)
      } catch (e: Exception) {
        promise.reject(
          "LOOPBACK_BIND_FAILED",
          "Could not start the sign-in listener on this device: ${e.message}",
          e,
        )
      }
    }
  }

  override fun waitForCallback(timeoutMs: Double, promise: Promise) {
    synchronized(lock) {
      val socket = serverSocket
      if (socket == null || socket.isClosed) {
        promise.reject(
          "LOOPBACK_NOT_RUNNING",
          "The sign-in listener is not running.",
        )
        return
      }
      if (pendingPromise != null) {
        promise.reject(
          "LOOPBACK_ALREADY_WAITING",
          "A sign-in is already waiting for the browser to return.",
        )
        return
      }
      pendingPromise = promise
      val timeout = timeoutMs.toLong().coerceAtLeast(1L)
      timeoutFuture = scheduler.schedule({
        val pending: Promise?
        synchronized(lock) {
          pending = pendingPromise
          pendingPromise = null
        }
        stopLocked()
        pending?.reject(
          "LOOPBACK_TIMEOUT",
          "Sign-in timed out waiting for the browser to return. Please try again.",
        )
      }, timeout, TimeUnit.MILLISECONDS)
      executor.execute { acceptLoop() }
    }
  }

  override fun stopListener(promise: Promise) {
    val pending: Promise?
    synchronized(lock) {
      pending = pendingPromise
      pendingPromise = null
    }
    timeoutFuture?.cancel(false)
    timeoutFuture = null
    stopLocked()
    pending?.reject(
      "LOOPBACK_CANCELLED",
      "Sign-in was cancelled.",
    )
    promise.resolve(true)
  }

  override fun onCatalystInstanceDestroy() {
    stopListenerSilently()
    super.onCatalystInstanceDestroy()
  }

  private fun stopListenerSilently() {
    synchronized(lock) {
      pendingPromise = null
    }
    timeoutFuture?.cancel(false)
    timeoutFuture = null
    stopLocked()
  }

  private fun stopLocked() {
    try {
      serverSocket?.close()
    } catch (_: Exception) {
      // Already closed — stop is idempotent.
    }
    synchronized(lock) {
      serverSocket = null
    }
  }

  /** Accept loop: runs on the single listener thread until stopped. */
  private fun acceptLoop() {
    while (true) {
      val socket = synchronized(lock) { serverSocket } ?: return
      val client: Socket
      try {
        client = socket.accept()
      } catch (_: SocketException) {
        return // Listener stopped.
      } catch (_: Exception) {
        return
      }
      try {
        handleClient(client)
      } catch (_: Exception) {
        // A malformed request must not kill the listener.
      } finally {
        try {
          client.close()
        } catch (_: Exception) {
        }
      }
      // handleClient stops the listener after a callback; exit then.
      if (synchronized(lock) { serverSocket } == null) {
        return
      }
    }
  }

  private fun handleClient(client: Socket) {
    val reader = BufferedReader(InputStreamReader(client.getInputStream(), StandardCharsets.UTF_8))
    val requestLine = reader.readLine() ?: return
    // Drain headers (until the blank line) so the browser is not left
    // with unread request bytes.
    var line: String?
    do {
      line = reader.readLine()
    } while (line != null && line.isNotEmpty())

    val parts = requestLine.split(" ")
    if (parts.size < 2) {
      writeResponse(client.getOutputStream(), 404, "Not found")
      return
    }
    val target = parts[1]
    val path = target.substringBefore('?')
    if (path != "/auth/callback") {
      writeResponse(client.getOutputStream(), 404, "Not found")
      return
    }
    val query = if (target.contains('?')) target.substringAfter('?') else ""
    val params = parseQuery(query)
    writeResponse(
      client.getOutputStream(),
      200,
      "<!doctype html><html><head><meta charset=\"utf-8\">" +
        "<title>Task Thread sign-in</title></head><body>" +
        "<h1>Signed in</h1><p>You can return to Task Thread.</p>" +
        "</body></html>",
    )
    val pending: Promise?
    synchronized(lock) {
      pending = pendingPromise
      pendingPromise = null
    }
    timeoutFuture?.cancel(false)
    timeoutFuture = null
    stopLocked()
    pending?.resolve(toWritableMap(params))
  }

  private fun toWritableMap(params: Map<String, String>): WritableMap {
    val map = Arguments.createMap()
    for ((key, value) in params) {
      when (key) {
        "code", "state", "client_id", "error", "error_description" ->
          map.putString(key, value)
        else -> {
          // Ignore unrelated query parameters.
        }
      }
    }
    return map
  }

  private fun parseQuery(query: String): Map<String, String> {
    val out = LinkedHashMap<String, String>()
    if (query.isEmpty()) {
      return out
    }
    for (pair in query.split('&')) {
      val idx = pair.indexOf('=')
      val rawKey = if (idx >= 0) pair.substring(0, idx) else pair
      val rawValue = if (idx >= 0) pair.substring(idx + 1) else ""
      val key = URLDecoder.decode(rawKey, "UTF-8")
      val value = URLDecoder.decode(rawValue, "UTF-8")
      if (!out.containsKey(key)) {
        out[key] = value
      }
    }
    return out
  }

  private fun writeResponse(out: OutputStream, status: Int, body: String) {
    val bytes = body.toByteArray(StandardCharsets.UTF_8)
    val reason = if (status == 200) "OK" else "Not Found"
    val head =
      "HTTP/1.1 $status $reason\r\n" +
        "Content-Type: text/html; charset=utf-8\r\n" +
        "Content-Length: ${bytes.size}\r\n" +
        "Connection: close\r\n\r\n"
    out.write(head.toByteArray(StandardCharsets.UTF_8))
    out.write(bytes)
    out.flush()
  }
}
