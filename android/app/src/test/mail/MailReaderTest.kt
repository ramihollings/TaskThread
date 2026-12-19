package com.taskthread.app.mail

import jakarta.mail.Session
import jakarta.mail.internet.MimeMessage
import javax.net.ssl.HostnameVerifier

// Offline fixtures only. Never attempt sign-in or contact a real mailbox.
fun main() {
  val reader = MailReader()
  val settings = reader.settings(true)
  check(settings["mail.imaps.ssl.enable"] == "true")
  check(settings["mail.imaps.ssl.hostnameverifier"] is HostnameVerifier)
  check(settings["mail.imaps.ssl.checkserveridentity"] == "true")
  check(settings["mail.imaps.socketFactory.fallback"] == "false")
  check(settings["mail.imaps.peek"] == "true")
  check(reader.settings(false)["mail.imaps.ssl.protocols"] == "TLSv1.2")
  check(validMailAddress("reader+digest@example.org"))
  check(!validMailAddress("reader@example.org?bcc=other@example.org"))
  check(!validMailAddress("reader@example.org\r\nBcc:a"))
  val session = Session.getInstance(settings)
  val transport = session.getStore("imaps")
  check(transport.urlName.protocol == "imaps")
  // Exercise the actual provider path through the factory. This literal requires
  // no DNS and our public-address guard must throw before Socket.connect.
  val refusal = runCatching {
    transport.connect("127.0.0.1", 993, "nobody@example.org", "fixture")
  }.exceptionOrNull()
  check(generateSequence(refusal) { it.cause }.any { it.message == "Blocked mail endpoint" })
  fun decode(source: String) = preview(MimeMessage(session, source.trimIndent().byteInputStream()))
  val newsletter = decode("""
    From: Science digest <digest@example.org>
    Subject: =?UTF-8?Q?Caf=C3=A9?=
    List-Id: digest.example.org
    MIME-Version: 1.0
    Content-Type: text/html; charset=UTF-8
    Content-Transfer-Encoding: quoted-printable

    <body><p>Space &amp; time =E2=9C=93</p><img src=3D"https://tracker.invalid/"><script>bad()</script></body>
  """)
  check(newsletter.title == "Café" && newsletter.sender == "digest@example.org")
  check(newsletter.newsletter && newsletter.text == "Space & time ✓")
  val mixed = decode("""
    Subject: Project notes
    MIME-Version: 1.0
    Content-Type: multipart/mixed; boundary=x

    --x
    Content-Type: text/plain; name=private.txt
    Content-Disposition: attachment

    do not show
    --x
    Content-Type: multipart/alternative; boundary=y

    --y
    Content-Type: text/html

    <p>HTML fallback</p>
    --y
    Content-Type: text/plain
    Content-Transfer-Encoding: base64

    a2VlcCB0aGlz
    --y--
    --x--
  """)
  check(!mixed.newsletter && mixed.text == "keep this")
  check(decode("Content-Type: text/plain\n\n" + "A".repeat(20_000)).text.length == 16_000)
  check(decode("Content-Type: application/pdf\n\nprivate data").text.isEmpty())
  reader.cancel()
  println("Mailbox MIME, privacy and transport checks passed.")
}
