package com.taskthread.app.download

import android.util.Base64
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Contains no provider exception/cause, which could expose request or credential data. */
class DownloadReauthorizationRequired : Exception(
    "Download authorization unavailable. Reauthorize and start the download again."
)

/** The existing nullable authToken column now contains only versioned authenticated ciphertext. */
internal class DownloadCredentialCipher(private val key: (create: Boolean) -> SecretKey?) {
    fun encrypt(token: String?, downloadId: String): String? {
        if (token == null) return null
        try {
            require(token.isNotBlank())
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, key(true) ?: throw DownloadReauthorizationRequired())
            cipher.updateAAD(downloadId.toByteArray(Charsets.UTF_8))
            val encrypted = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
            return PREFIX + Base64.encodeToString(cipher.iv + encrypted, Base64.NO_WRAP)
        } catch (_: Exception) {
            throw DownloadReauthorizationRequired()
        }
    }

    fun decrypt(stored: String?, downloadId: String): String? {
        if (stored == null) return null // Public downloads remain public.
        try {
            // Fail closed for legacy plaintext; never reinterpret an unavailable token as public.
            require(stored.startsWith(PREFIX))
            val bytes = Base64.decode(stored.substring(PREFIX.length), Base64.NO_WRAP)
            require(bytes.size >= IV_BYTES + 16)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key(false) ?: throw DownloadReauthorizationRequired(),
                GCMParameterSpec(128, bytes.copyOfRange(0, IV_BYTES)))
            cipher.updateAAD(downloadId.toByteArray(Charsets.UTF_8))
            return String(cipher.doFinal(bytes.copyOfRange(IV_BYTES, bytes.size)), Charsets.UTF_8)
        } catch (_: Exception) {
            throw DownloadReauthorizationRequired()
        }
    }

    companion object {
        const val PREFIX = "ttcred:v1:"
        private const val IV_BYTES = 12
    }
}
