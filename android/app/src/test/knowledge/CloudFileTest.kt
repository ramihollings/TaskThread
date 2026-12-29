package com.taskthread.app

import okhttp3.CookieJar
import okhttp3.Credentials
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer

private inline fun reject(code: String, action: () -> Unit) {
  val error = runCatching(action).exceptionOrNull()
  check(error is CloudError && error.code == code) { "Expected $code, received $error" }
}

// An in-memory DAV origin: every request passes through the actual request,
// conditional-write, encryption and response code. No sockets or real accounts.
fun main() {
  val address = "https://files.example.org/dav/data.ttsync"
  val user = "reader"
  val password = "fixture-credential"
  val secret = "a different test passphrase"
  val note = """{"notes":[{"text":"A cloud 🪶"}]}"""
  var stored: ByteArray? = null
  var tag = "\"1\""
  var status = 0
  var calls = 0
  var discard = false
  var frozen = false
  val base = OkHttpClient.Builder().addInterceptor { chain ->
    val req = chain.request()
    calls++
    check(req.url.toString() == address)
    check(req.header("Authorization") == Credentials.basic(user, password, Charsets.UTF_8))
    check(req.header("Cookie") == null && req.header("Accept-Encoding") == "identity")
    val response = Response.Builder().request(req).message("DAV").protocol(Protocol.HTTP_1_1)
    if (status > 0) {
      response.code(status).header("Location", "https://other.example.org/")
    } else if (req.method == "GET") {
      check(req.header("If-None-Match") == null && req.header("If-Match") == null)
      response.code(if (stored == null) 404 else 200).header("ETag", tag)
    } else {
      check(req.method == "PUT")
      val canWrite = if (stored == null) req.header("If-None-Match") == "*"
        else req.header("If-Match") == tag
      if (canWrite) {
        response.code(if (stored == null) 201 else 204)
        if (!discard) stored = Buffer().apply { req.body!!.writeTo(this) }.readByteArray()
        if (!frozen) tag = "\"version-$calls\""
      } else response.code(412)
    }
    response.body((stored ?: byteArrayOf()).toResponseBody()).build()
  }.build()
  val client = personalCloudClient(base)
  check(!client.followRedirects && !client.followSslRedirects && !client.retryOnConnectionFailure)
  check(client.cookieJar === CookieJar.NO_COOKIES)
  fun read(key: String = secret) = CloudFile(client).read(address, user, password, key)
  fun write(etag: String, value: String = note) = CloudFile(client).write(address, user, password, secret, etag, value)

  for (bad in listOf("http://files.example.org/data.ttsync", "https://me:abc@files.example.org/data.ttsync",
    "https://files.example.org:4433/data.ttsync", "$address?tracking=true", "$address#test", "$address.pdf")) {
    reject("E_UNSUPPORTED") { CloudFile(client).read(bad, user, password, secret) }
  }
  reject("E_UNSUPPORTED") { read(password) }
  reject("E_UNSUPPORTED") { read("short") }
  reject("E_UNSUPPORTED") { write("*") }
  reject("E_UNSUPPORTED") { write("W/\"etag\"") }
  reject("E_LIMIT") { write("", "🌄".repeat(1_048_577)) }
  val stopped = CloudFile(client)
  stopped.cancel()
  reject("E_NETWORK") { stopped.write(address, user, password, secret, "", note) }
  check(calls == 0)
  check(read() == ("" to ""))
  discard = true
  reject("E_CONFLICT") { write("") }
  discard = false
  check(write(""))
  val first = stored!!
  check(!first.toString(Charsets.UTF_8).contains("A cloud"))
  check(runCatching { KnowledgeArchive.open(first.inputStream(), secret) }.isFailure)
  check(read() == (tag to note))
  reject("E_DECRYPT") { read("a different key") }
  reject("E_CONFLICT") { write("") }
  reject("E_CONFLICT") { write("\"stale\"") }
  check(stored === first)
  check(write(tag, "updated"))
  check(read().second == "updated")
  discard = true
  reject("E_CONFLICT") { write(tag, "server failed to store this") }
  discard = false
  frozen = true
  reject("E_UNSUPPORTED") { write(tag, "known broken versioning") }
  stored = KnowledgeArchive.seal(note, secret)
  reject("E_DECRYPT") { read() }
  KnowledgeArchive.Kind.SYNC.magic.toByteArray().copyInto(stored!!)
  reject("E_DECRYPT") { read() }
  stored = ByteArray(KnowledgeArchive.Kind.SYNC.maxBytes + 1)
  reject("E_LIMIT") { read() }
  tag = "W/\"weak\""
  reject("E_UNSUPPORTED") { read() }
  for ((http, error) in mapOf(401 to "E_AUTH", 403 to "E_AUTH", 307 to "E_UNSUPPORTED",
    503 to "E_NETWORK", 409 to "E_CONFLICT", 507 to "E_LIMIT")) {
    status = http
    reject(error) { read() }
  }
  println("Encrypted DAV round trip, archive isolation, preconditions, policy, cancellation and error checks passed.")
}
