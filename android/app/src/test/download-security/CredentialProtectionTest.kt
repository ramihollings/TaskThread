package com.taskthread.app.download

import javax.crypto.KeyGenerator

fun main() {
    verifyDownloadAttemptTracking()
    val entity = DownloadEntity("secret-id", "https://private.example/?token=secret", "/private/path",
        0, 0, DownloadStatus.QUEUED, 0, NetworkType.ANY, 0, "private error", "private-token")
    check(listOf("secret-id", "private.example", "/private/path", "private error", "private-token")
        .none { entity.toString().contains(it) })
    val key = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
    val protector = DownloadCredentialCipher { key }
    val token = "private-bearer-token"
    val encrypted = protector.encrypt(token, "download-one")!!
    check(!encrypted.contains(token))
    check(encrypted != protector.encrypt(token, "download-one"))
    // A fresh instance models process restart with the same persistent key.
    check(DownloadCredentialCipher { key }.decrypt(encrypted, "download-one") == token)
    check(protector.encrypt(null, "public") == null)
    check(protector.decrypt(null, "public") == null)
    fun rejects(block: () -> Unit) {
        try { block(); error("Expected reauthorization") }
        catch (e: DownloadReauthorizationRequired) { check(!e.toString().contains(token)) }
    }
    rejects { DownloadCredentialCipher { null }.encrypt(token, "download-one") }
    rejects { protector.encrypt("", "download-one") }
    rejects { protector.decrypt(token, "download-one") } // legacy plaintext is never sent
    rejects { protector.decrypt(encrypted, "download-two") } // row swapping
    rejects { protector.decrypt(encrypted.dropLast(4) + "AAAA", "download-one") }
    rejects { DownloadCredentialCipher { null }.decrypt(encrypted, "download-one") }
    val otherKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
    rejects { DownloadCredentialCipher { otherKey }.decrypt(encrypted, "download-one") }
    rejects { protector.decrypt("ttcred:v1:garbage", "download-one") }
    println("Credential protection behavior passed")
}
