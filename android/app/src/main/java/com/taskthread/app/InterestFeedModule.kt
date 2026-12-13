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
import java.io.IOException
import java.net.InetAddress
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

// Separate from app networking: no session cookies, API keys or URL logging.
// OkHttp resolves every redirect through the same public address filter.
private fun publicAddress(ip: InetAddress): Boolean {
  if (ip.isAnyLocalAddress || ip.isLinkLocalAddress || ip.isLoopbackAddress ||
      ip.isSiteLocalAddress || ip.isMulticastAddress) return false
  val bytes = ip.address.map { it.toInt() and 255 }
  val (a, b) = bytes
  if (bytes.size == 16) return a in 32..63 && !(a == 32 && b == 2)
  return a in 1..223 && !(a == 100 && b in 64..127) &&
    !(a == 198 && b in 18..19) && !(a == 192 && b == 0)
}

@ReactModule(name = NativeInterestFeedSpec.NAME)
class InterestFeedModule(context: ReactApplicationContext) : NativeInterestFeedSpec(context) {
  private val calls = ConcurrentHashMap<String, Call>()
  private val client = OkHttpClient.Builder()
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

  override fun getName() = NativeInterestFeedSpec.NAME
  override fun cancel(id: String) { calls.remove(id)?.cancel() }
  override fun invalidate() {
    client.dispatcher.cancelAll()
    calls.clear()
    super.invalidate()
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
