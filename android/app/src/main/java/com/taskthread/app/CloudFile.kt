package com.taskthread.app

import okhttp3.Call
import okhttp3.Credentials
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.IOException
import java.util.concurrent.TimeUnit

internal class CloudError(val code: String) : IOException(code)

internal fun personalCloudClient(base: OkHttpClient) = base.newBuilder()
  .followRedirects(false)
  .followSslRedirects(false)
  .retryOnConnectionFailure(false)
  .callTimeout(45, TimeUnit.SECONDS)
  .build()

/** Single operation, scoped to the exact WebDAV file chosen by the user.
 * The app's public HTTPS client supplies DNS and connected-address checks.
 * No WebView cookies, retries, redirects or plaintext files on disk. */
internal class CloudFile(private val client: OkHttpClient) {
  @Volatile private var active: Call? = null
  @Volatile private var cancelled = false
  private val format = KnowledgeArchive.Kind.SYNC
  private val strongTag = Regex("\"[!#-~]{1,510}\"")

  fun cancel() {
    cancelled = true
    active?.cancel()
  }

  private fun checkActive() {
    if (cancelled) throw CloudError("E_NETWORK")
  }

  private fun request(url: String, user: String, password: String, passphrase: String): Request.Builder {
    checkActive()
    val target = url.toHttpUrlOrNull() ?: throw CloudError("E_UNSUPPORTED")
    fun valid(value: String) = value.length in 1..512 && value.isNotBlank() && value.none { it.isISOControl() }
    if (!target.isHttps || target.port != 443 || target.username.isNotEmpty() || target.password.isNotEmpty() ||
      target.fragment != null || target.query != null || !target.encodedPath.endsWith(".ttsync") ||
      url.length > 4096 || url.any { it.isISOControl() || it == '\\' } ||
      !valid(user) || ':' in user || !valid(password) ||
      passphrase.trim().length < 12 || passphrase.length > 256 || passphrase == password)
      throw CloudError("E_UNSUPPORTED")
    return Request.Builder().url(target)
      .header("Authorization", Credentials.basic(user, password, Charsets.UTF_8))
      .header("Cache-Control", "no-store, no-cache")
      .header("Accept-Encoding", "identity")
  }

  private fun <T> execute(request: Request, decode: (Response) -> T): T {
    val call = client.newCall(request)
    active = call
    try {
      checkActive() // Also catches cancellation during key derivation.
      return call.execute().use { response ->
        when (response.code) {
          401, 403 -> throw CloudError("E_AUTH")
          409, 412 -> throw CloudError("E_CONFLICT")
          413, 507 -> throw CloudError("E_LIMIT")
          in 300..399, 405, 428 -> throw CloudError("E_UNSUPPORTED")
        }
        decode(response).also { checkActive() }
      }
    } finally {
      active = null
    }
  }

  private fun fetch(request: Request): Pair<String, ByteArray>? = execute(request) { response ->
    if (response.code == 404) return@execute null
    if (response.code != 200) throw CloudError("E_NETWORK")
    val tag = response.headers("ETag").singleOrNull()
    if (tag == null || !strongTag.matches(tag)) throw CloudError("E_UNSUPPORTED")
    val body = response.body ?: throw CloudError("E_NETWORK")
    val source = body.source()
    if (body.contentLength() > format.maxBytes || source.request(format.maxBytes + 1L))
      throw CloudError("E_LIMIT")
    tag to source.readByteArray()
  }

  fun read(url: String, user: String, password: String, passphrase: String): Pair<String, String> {
    val (tag, bytes) = fetch(request(url, user, password, passphrase).get().build()) ?: return "" to ""
    val plaintext = try {
      KnowledgeArchive.open(bytes, passphrase, format)
    } catch (_: Exception) {
      throw CloudError("E_DECRYPT")
    }
    checkActive()
    return tag to plaintext
  }

  fun write(url: String, user: String, password: String, passphrase: String, etag: String, payload: String): Boolean {
    val builder = request(url, user, password, passphrase)
    val readBack = builder.get().build()
    when {
      etag.isEmpty() -> builder.header("If-None-Match", "*")
      strongTag.matches(etag) -> builder.header("If-Match", etag)
      else -> throw CloudError("E_UNSUPPORTED")
    }
    if (payload.isEmpty() || payload.length > format.limit) throw CloudError("E_LIMIT")
    val plaintext = payload.toByteArray()
    if (plaintext.size > format.limit) throw CloudError("E_LIMIT")
    val bytes = try {
      KnowledgeArchive.seal(plaintext, passphrase, format)
    } finally {
      plaintext.fill(0)
    }
    val body = bytes.toRequestBody("application/octet-stream".toMediaType())
    execute(builder.put(body).build()) { response ->
      // A 202 can indicate queued work that has not yet committed.
      if (response.code !in setOf(200, 201, 204)) throw CloudError("E_NETWORK")
    }
    // Validate the actual stored bytes. A login page or a queued upload
    // must never advance this phone's deletion checkpoint.
    val (newTag, stored) = fetch(readBack) ?: throw CloudError("E_CONFLICT")
    if (!stored.contentEquals(bytes)) throw CloudError("E_CONFLICT")
    if (etag == newTag) throw CloudError("E_UNSUPPORTED")
    return true
  }
}
