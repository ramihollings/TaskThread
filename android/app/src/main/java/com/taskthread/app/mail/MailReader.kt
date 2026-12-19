package com.taskthread.app.mail

import com.taskthread.app.publicAddress
import jakarta.mail.FetchProfile
import jakarta.mail.Folder
import jakarta.mail.Message
import jakarta.mail.MessageRemovedException
import jakarta.mail.Multipart
import jakarta.mail.Part
import jakarta.mail.Session
import jakarta.mail.UIDFolder
import jakarta.mail.internet.ContentType
import jakarta.mail.internet.InternetAddress
import jakarta.mail.internet.MimeUtility
import okhttp3.OkHttpClient
import org.eclipse.angus.mail.imap.IMAPFolder
import org.jsoup.Jsoup
import java.io.IOException
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.Socket
import java.net.SocketAddress
import java.security.MessageDigest
import java.util.Properties
import java.util.concurrent.CopyOnWriteArrayList
import javax.net.SocketFactory

internal const val MAIL_LIMIT = 25
private const val MAX_TEXT = 16_000
private const val MAX_PART_BYTES = 384 * 1024
private val hostPattern = Regex("""([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}""")
private val addressPattern = Regex("""[A-Za-z0-9_+.'-]{1,64}@[A-Za-z0-9.-]+""")
private val unsafeHeader = Regex("""[\p{Cc}\p{Cf}]""")
internal fun validMailAddress(address: String) =
  address.length <= 254 && addressPattern.matches(address) &&
    hostPattern.matches(address.substringAfter('@').lowercase())

internal data class MailPreview(
  val title: String, val sender: String, val text: String, val date: Long, val newsletter: Boolean,
)

// Select one readable variant. Never ask the mail library for an attachment,
// nested forwarded message, image, or handler for an arbitrary MIME type.
private fun readablePart(part: Part, depth: Int = 0): Part? {
  if (depth > 4 || Part.ATTACHMENT.equals(part.disposition, true) || !part.fileName.isNullOrEmpty()) return null
  if (part.isMimeType("text/plain") || part.isMimeType("text/html")) return part
  if (!part.isMimeType("multipart/*")) return null
  val multi = part.content as? Multipart ?: return null
  var fallback: Part? = null
  for (index in 0 until multi.count.coerceAtMost(12)) {
    val next = readablePart(multi.getBodyPart(index), depth + 1) ?: continue
    if (next.isMimeType("text/plain")) return next
    if (fallback == null) fallback = next
    if (!part.isMimeType("multipart/alternative")) break
  }
  return fallback
}

private fun previewText(message: Message): String {
  val part = readablePart(message) ?: return ""
  if (part.size > MAX_PART_BYTES) return ""
  val encoding = ContentType(part.contentType).getParameter("charset") ?: "UTF-8"
  val charset = runCatching { charset(MimeUtility.javaCharset(encoding)) }.getOrDefault(Charsets.UTF_8)
  val raw = part.inputStream.bufferedReader(charset).use { reader ->
    val chars = CharArray(MAX_PART_BYTES)
    var used = 0
    while (used < chars.size) {
      val len = reader.read(chars, used, chars.size - used)
      if (len <= 0) break
      used += len
    }
    String(chars, 0, used)
  }
  // A local HTML parser, never a browser or URL loader. No links, CSS or tracking pixels.
  val text = if (part.isMimeType("text/html")) {
    val body = Jsoup.parseBodyFragment(raw).body()
    body.select("script,style,img,svg,iframe,object,noscript,form,[hidden]").remove()
    body.text()
  } else raw.replace("\r\n", "\n").replace('\u0000', ' ')
  return text.trim().let { if (it.length > MAX_TEXT) it.take(MAX_TEXT - 1) + "…" else it }
}

internal fun preview(message: Message): MailPreview {
  val from = (message.from?.singleOrNull() as? InternetAddress)?.address.orEmpty()
  val subject = unsafeHeader.replace(message.subject.orEmpty().take(240), " ").trim()
  return MailPreview(
    title = subject.ifEmpty { "No subject" },
    sender = from.takeIf(::validMailAddress).orEmpty(),
    text = try { previewText(message) } catch (_: Exception) { "" },
    date = message.receivedDate?.time ?: message.sentDate?.time ?: 0L,
    newsletter = message.getHeader("List-Id") != null || message.getHeader("List-Unsubscribe") != null,
  )
}

/** One short-lived read. Closing the underlying sockets also cancels login and blocked I/O. */
internal class MailReader : SocketFactory() {
  private val sockets = CopyOnWriteArrayList<Socket>()
  @Volatile private var cancelled = false

  fun cancel() {
    cancelled = true
    sockets.forEach { try { it.close() } catch (_: IOException) {} }
  }

  // Angus wraps this transport in the system SSLSocket before returning it to IMAP.
  override fun createSocket(): Socket = object : Socket(Proxy.NO_PROXY) {
    override fun connect(endpoint: SocketAddress?, timeout: Int) {
      val target = endpoint as? InetSocketAddress ?: throw IOException()
      if (cancelled || target.port != 993 || target.address?.let(::publicAddress) != true) {
        throw IOException("Blocked mail endpoint")
      }
      super.connect(target, timeout)
    }
  }.also { sockets.add(it) }

  override fun createSocket(host: String, port: Int): Socket = throw IOException()
  override fun createSocket(host: String, port: Int, local: InetAddress, localPort: Int): Socket = throw IOException()
  override fun createSocket(host: InetAddress, port: Int): Socket = throw IOException()
  override fun createSocket(host: InetAddress, port: Int, local: InetAddress, localPort: Int): Socket = throw IOException()

  internal fun settings(tls13: Boolean) = Properties().apply {
    setProperty("mail.imaps.ssl.enable", "true")
    setProperty("mail.imaps.ssl.protocols", if (tls13) "TLSv1.3 TLSv1.2" else "TLSv1.2")
    setProperty("mail.imaps.ssl.checkserveridentity", "true")
    // Enforce SAN matching even on Android providers that ignore the LDAPS endpoint algorithm.
    put("mail.imaps.ssl.hostnameverifier", OkHttpClient().hostnameVerifier)
    put("mail.imaps.socketFactory", this@MailReader)
    setProperty("mail.imaps.socketFactory.fallback", "false")
    setProperty("mail.imaps.connectiontimeout", "10000")
    setProperty("mail.imaps.timeout", "12000")
    setProperty("mail.imaps.peek", "true")
    setProperty("mail.imaps.fetchsize", "65536")
    setProperty("mail.imaps.auth.mechanisms", "PLAIN LOGIN")
  }

  fun read(host: String, address: String, password: String, tls13: Boolean): Map<String, MailPreview> {
    require(host.length <= 253 && hostPattern.matches(host) && validMailAddress(address))
    require(password.length in 1..256 && !unsafeHeader.containsMatchIn(password))
    check(!cancelled)
    val result = linkedMapOf<String, MailPreview>()
    val session = Session.getInstance(settings(tls13))
    session.getStore("imaps").use { store ->
      store.connect(host, 993, address, password)
      val folder = store.getFolder("INBOX") as IMAPFolder
      folder.open(Folder.READ_ONLY)
      try {
        val count = folder.messageCount
        if (count <= 0) return result
        val messages = folder.getMessages((count - MAIL_LIMIT + 1).coerceAtLeast(1), count)
        folder.fetch(messages, FetchProfile().apply {
          add(FetchProfile.Item.ENVELOPE)
          add(FetchProfile.Item.CONTENT_INFO)
          add(UIDFolder.FetchProfileItem.UID)
          add(IMAPFolder.FetchProfileItem.INTERNALDATE)
          add("List-Id")
          add("List-Unsubscribe")
        })
        val scope = "$host/$address/${folder.uidValidity}"
        val digest = MessageDigest.getInstance("SHA-256")
        for (message in messages.reversed()) {
          check(!cancelled)
          try {
            val uid = folder.getUID(message)
            if (uid <= 0L) continue
            val key = digest.digest("$scope/$uid".toByteArray()).take(16).joinToString("") { "%02x".format(it) }
            result[key] = preview(message)
          } catch (_: MessageRemovedException) { /* Expunged on another device. */ }
        }
      } finally {
        folder.close(false)
      }
    }
    check(!cancelled)
    return result
  }
}
