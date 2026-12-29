package com.taskthread.app

import android.graphics.BitmapFactory
import android.util.Base64
import com.facebook.react.TurboReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.taskthread.app.specs.NativeInterestFeedSpec
import okhttp3.*
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.net.InetAddress
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

// Separate from app networking: no session cookies, API keys or URL logging.
// OkHttp resolves every redirect through the same public address filter.
@ReactModule(name = NativeInterestFeedSpec.NAME)
class InterestFeedModule(context: ReactApplicationContext) : NativeInterestFeedSpec(context) {
  private val calls = ConcurrentHashMap<String, Call>()
  private val client = feedClient()
  override fun setScheduled(urls: ReadableArray, promise: Promise) {
    try {
      val selected = (0 until urls.size()).map { requireNotNull(urls.getString(it)) }
      promise.resolve(FeedWorker.configure(reactApplicationContext, selected))
    } catch (_: Exception) { promise.reject("E_FEED", "Could not schedule these feeds.") }
  }
  override fun scheduled(promise: Promise) {
    promise.resolve(Arguments.fromList(FeedWorker.sources(reactApplicationContext).toList()))
  }
  override fun cached(url: String, promise: Promise) {
    try {
      val file = FeedWorker.file(reactApplicationContext, url)
      val allowed = url in FeedWorker.sources(reactApplicationContext) && file.length() in 1..2097152L
      promise.resolve(Arguments.createMap().apply {
        putDouble("at", if (allowed) file.lastModified().toDouble() else 0.0)
        putString("xml", if (allowed) file.readText() else "")
      })
    } catch (_: Exception) { promise.reject("E_FEED", "Could not read the saved feed.") }
  }
  override fun getName() = NativeInterestFeedSpec.NAME
  override fun cancel(id: String) { calls.remove(id)?.cancel() }
  override fun invalidate() {
    client.dispatcher.cancelAll()
    calls.clear()
    super.invalidate()
  }
  // Isolated from WebView cookies. Reuse the public DNS and socket checks above.
  // Never forward a token/session on a redirect, or retry a metered request.
  private val connections = client.newBuilder().followRedirects(false).retryOnConnectionFailure(false).build()

  override fun requestComposio(id: String, url: String, method: String, body: String, key: String, promise: Promise) {
    val call = try {
      val target = url.toHttpUrl()
      require(target.isHttps && target.host == "backend.composio.dev" && target.port == 443 &&
        target.username.isEmpty() && target.password.isEmpty() && target.encodedPath.startsWith("/api/v3.1/") &&
        method in setOf("GET", "POST", "DELETE") && key.isNotBlank())
      val payload = if (method == "POST") body.toRequestBody("application/json".toMediaType()) else null
      connections.newCall(Request.Builder().url(target).header("x-api-key", key).method(method, payload).build())
    } catch (_: Exception) {
      promise.reject("E_CONNECTION", "Invalid project request.")
      return
    }
    enqueueConnection(id, call, promise)
  }

  // An invite authenticates to the origin the user chose. Never send a
  // Composio project key through this path, including on redirects.
  override fun requestConnectLink(id: String, url: String, body: String, code: String, promise: Promise) {
    val call = try {
      val target = url.toHttpUrl()
      require(target.isHttps && target.port == 443 && target.username.isEmpty() && target.password.isEmpty()
        && target.query == null && target.fragment == null && code.matches(Regex("[A-Za-z0-9_-]{32,128}")))
      val request = Request.Builder().url(target).header("Authorization", "Bearer $code")
      when (target.encodedPath) {
        "/v1/accounts" -> require(body.isEmpty())
        "/v1/link", "/v1/read", "/v1/disconnect" -> {
          require(body.length in 1..1024)
          request.post(body.toRequestBody("application/json".toMediaType()))
        }
        else -> throw IllegalArgumentException()
      }
      connections.newCall(request.build())
    } catch (_: Exception) {
      promise.reject("E_CONNECTION", "Invalid connection service.")
      return
    }
    enqueueConnection(id, call, promise)
  }

  override fun readMcp(id: String, url: String, body: String, authorization: String,
                       session: String, version: String, promise: Promise) {
    val call = try {
      val target = url.toHttpUrl()
      require(target.isHttps && target.port == 443 && target.username.isEmpty() && target.password.isEmpty()
        && target.query == null && target.fragment == null)
      val rpc = JSONObject(body)
      require(rpc.getString("jsonrpc") == "2.0" && rpc.getString("method") in
        setOf("initialize", "notifications/initialized", "resources/list", "resources/read"))
      val request = Request.Builder().url(target)
        .header("Accept", "application/json, text/event-stream")
        .post(body.toRequestBody("application/json".toMediaType()))
      if (authorization.isNotEmpty()) request.header("Authorization", authorization)
      if (session.isNotEmpty()) request.header("Mcp-Session-Id", session)
      if (version.isNotEmpty()) request.header("MCP-Protocol-Version", version)
      connections.newCall(request.build())
    } catch (_: Exception) {
      promise.reject("E_CONNECTION", "Invalid source request.")
      return
    }
    enqueueConnection(id, call, promise)
  }

  private fun enqueueConnection(id: String, call: Call, promise: Promise) {
    calls[id] = call
    call.enqueue(object : okhttp3.Callback {
      override fun onFailure(call: Call, e: IOException) {
        calls.remove(id)
        promise.reject("E_CONNECTION", "Source unavailable.")
      }
      override fun onResponse(call: Call, response: Response) {
        try {
          response.use {
            val source = requireNotNull(it.body).source()
            require(!source.request(1_048_577L))
            promise.resolve(Arguments.createMap().apply {
              putInt("status", it.code)
              putString("type", it.header("Content-Type").orEmpty())
              putString("session", it.header("Mcp-Session-Id").orEmpty())
              putString("text", if (it.isSuccessful) source.readUtf8() else "")
            })
          }
        } catch (_: Exception) {
          promise.reject("E_CONNECTION", "Could not read this source.")
        } finally { calls.remove(id) }
      }
    })
  }

  override fun read(id: String, url: String, image: Boolean, promise: Promise) {
    val call = try {
      val target = url.toHttpUrl()
      require(target.isHttps && target.port == 443 && target.username.isEmpty() && target.password.isEmpty())
      client.newCall(Request.Builder().url(target).header("User-Agent", "TaskThread/1.0 RSS reader").build())
    } catch (_: Exception) {
      promise.reject("E_FEED", "Use a public HTTPS address.")
      return
    }
    calls[id] = call
    call.enqueue(object : okhttp3.Callback {
      override fun onFailure(call: Call, e: IOException) {
        calls.remove(id)
        promise.reject("E_FEED", "Source unavailable.")
      }
      override fun onResponse(call: Call, response: Response) {
        try {
          val value = response.use {
            require(it.isSuccessful)
            val body = requireNotNull(it.body)
            val source = body.source()
            require(!source.request(2_097_153L))
            val bytes = source.readByteArray()
            if (!image) return@use String(bytes, Charsets.UTF_8)
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            require(bounds.outWidth in 1..4096 && bounds.outHeight in 1..4096 &&
              bounds.outWidth.toLong() * bounds.outHeight <= 8_000_000 &&
              bounds.outMimeType in listOf("image/jpeg", "image/png", "image/webp"))
            "data:${bounds.outMimeType};base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
          }
          promise.resolve(value)
        } catch (_: Exception) {
          promise.reject("E_FEED", "Could not read this source.")
        } finally { calls.remove(id) }
      }
    })
  }
}
class InterestFeedPackage : TurboReactPackage() {
  override fun getModule(name: String, context: ReactApplicationContext): NativeModule? =
    if (name == NativeInterestFeedSpec.NAME) InterestFeedModule(context) else null
  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(NativeInterestFeedSpec.NAME to ReactModuleInfo(NativeInterestFeedSpec.NAME,
      NativeInterestFeedSpec.NAME, false, false, false, false, true))
  }
}

internal fun feedClient() = OkHttpClient.Builder()
    .dns(object : Dns {
      override fun lookup(hostname: String) = Dns.SYSTEM.lookup(hostname).filter(::publicAddress)
        .ifEmpty { throw java.net.UnknownHostException("Public hosts only") }
    })
    .proxy(java.net.Proxy.NO_PROXY)
    .followSslRedirects(false)
    .addNetworkInterceptor { chain ->
      val url = chain.request().url
      if (!url.isHttps || url.port != 443 || url.username.isNotEmpty() || url.password.isNotEmpty()
          || chain.connection()?.route()?.socketAddress?.address?.let(::publicAddress) != true)
        throw IOException("Public HTTPS only")
      chain.proceed(chain.request())
    }
    .callTimeout(18, TimeUnit.SECONDS)
    .build()
