package com.taskthread.app

import okhttp3.OkHttpClient
import java.io.File
import java.net.Proxy
import java.security.KeyStore
import java.security.cert.CertificateFactory
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManagerFactory
import javax.net.ssl.X509TrustManager

fun main(args: Array<String>) {
  val cert = File(args[0]).inputStream().use { CertificateFactory.getInstance("X.509").generateCertificate(it) }
  val store = KeyStore.getInstance(KeyStore.getDefaultType()).apply {
    load(null, null)
    setCertificateEntry("loopback", cert)
  }
  val trust = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm()).apply { init(store) }
  val manager = trust.trustManagers.filterIsInstance<X509TrustManager>().single()
  val tls = SSLContext.getInstance("TLS").apply { init(null, arrayOf(manager), null) }
  val port = args[1].toInt()
  val url = "https://127.0.0.1/TaskThread.ttsync"
  val responses = ConcurrentLinkedQueue<Int>()
  val owner = "thread"
  val password = System.getenv("E2E_APP_PASSWORD") ?: error("Missing fixture")
  val phrase = System.getenv("E2E_PASSPHRASE") ?: error("Missing fixture")

  // The only interceptor is a test-only port adapter. CloudFile validates the
  // standard HTTPS URL normally. Trust exactly the loopback certificate.
  fun makeClient() = personalCloudClient(OkHttpClient.Builder().proxy(Proxy.NO_PROXY)
    .sslSocketFactory(tls.socketFactory, manager)
    .addInterceptor { chain ->
      val request = chain.request()
      check(request.url.toString() == url)
      val local = request.url.newBuilder().port(port).build()
      chain.proceed(request.newBuilder().url(local).build()).also { response ->
        if (request.method == "PUT") responses.add(response.code)
      }
    }.build())
  val a = makeClient()
  val b = makeClient()
  fun get(client: OkHttpClient, credentials: String = password, passphrase: String = phrase) =
    CloudFile(client).read(url, owner, credentials, passphrase)
  fun put(client: OkHttpClient, tag: String, body: String) {
    check(CloudFile(client).write(url, owner, password, phrase, tag, body))
  }
  fun expect(code: String, block: () -> Unit) {
    val failure = runCatching(block).exceptionOrNull()
    check(failure is CloudError && failure.code == code) {
      "Expected $code, got ${(failure as? CloudError)?.code ?: failure?.javaClass?.simpleName}"
    }
  }
  fun sample(revision: Int, name: String) = """
    {"format":"task-thread.sync.v1","library":"b8fc9eae-a01c-4b59-90f6-167c87654321",
     "revision":$revision,"notebook":{"notes":[{"id":"example-one","text":"$name #parks 🪶",
     "updated":$revision}],"saved":[],"sources":[]}}
  """.trimIndent()
  val first = sample(1, "Sunrise")
  val next = sample(2, "Sunset")
  val latest = sample(3, "Night sky")
  expect("E_AUTH") { get(a, password + "A") }
  check(get(a) == ("" to ""))
  check(get(b) == ("" to ""))
  println("PASS independent empty reads and app authorization")
  put(a, "", first)
  val (t1, b1) = get(b)
  check(b1 == first && t1.isNotEmpty())
  expect("E_DECRYPT") { get(b, password, phrase + "!") }
  println("PASS first create, verified write, second-client Unicode decrypt and incorrect passphrase")
  expect("E_CONFLICT") { put(b, "", latest) }
  check(get(a) == (t1 to first))
  println("PASS second cold writer cannot overwrite existing data")
  put(b, t1, next)
  val (t2, a2) = get(a)
  check(t2.isNotEmpty() && t1 != t2 && a2 == next)
  expect("E_CONFLICT") { put(a, t1, latest) }
  check(get(b) == (t2 to next))
  println("PASS second-client edit, ETag advance, stale update rejected, remote content retained")
  put(a, t2, latest)
  check(get(b).second == latest)
  println("PASS fresh retry and bidirectional round trip")
  val ready = CyclicBarrier(2)
  val pool = Executors.newFixedThreadPool(2)
  val previous = get(a).first
  val outcomes = try {
    listOf(a to sample(4, "Morning"), b to sample(4, "Evening")).map { (client, data) ->
      pool.submit<String> {
        ready.await()
        try {
          put(client, previous, data)
          data
        } catch (error: CloudError) {
          check(error.code == "E_CONFLICT")
          ""
        }
      }
    }.map { it.get() }
  } finally {
    pool.shutdownNow()
  }
  check(outcomes.count { it.isNotEmpty() } == 1)
  val (winnerTag, winner) = get(b)
  check(outcomes.single { it.isNotEmpty() } == winner)
  println("PASS two concurrent writers, exactly one win and one 412")
  val value = sample(5, "Full size")
  val full = value + " ".repeat(4 * 1024 * 1024 - value.toByteArray().size)
  put(a, winnerTag, full)
  val (fullTag, fullRead) = get(b)
  check(fullRead == full)
  expect("E_LIMIT") { put(b, fullTag, full + " ") }
  println("PASS native 4 MiB round trip, 4 MiB + 1 rejected")
  check(responses.groupingBy { it }.eachCount() == mapOf(201 to 1, 204 to 4, 412 to 3))
  a.connectionPool.evictAll()
  b.connectionPool.evictAll()
}
