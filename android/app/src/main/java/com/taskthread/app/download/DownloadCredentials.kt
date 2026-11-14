package com.taskthread.app.download

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.security.keystore.KeyPermanentlyInvalidatedException
import java.security.UnrecoverableKeyException
import javax.crypto.Cipher
import java.security.KeyStore
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

internal object DownloadCredentials {
    private const val ALIAS = "taskthread.download.credentials.v1"
    private val cipher = DownloadCredentialCipher { create -> loadKey(create) }

    // Serialize key creation across the module and WorkManager in this process.
    @Synchronized
    private fun loadKey(create: Boolean): SecretKey? {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        try {
            (store.getKey(ALIAS, null) as? SecretKey)?.let { existing ->
                // A newly authorized download can replace an invalidated key. Old rows still
                // fail authentication with the replacement and must be authorized again.
                if (create) Cipher.getInstance("AES/GCM/NoPadding").init(Cipher.ENCRYPT_MODE, existing)
                return existing
            }
        } catch (e: KeyPermanentlyInvalidatedException) {
            if (!create) throw e
            store.deleteEntry(ALIAS)
        } catch (e: UnrecoverableKeyException) {
            if (!create) throw e
            store.deleteEntry(ALIAS)
        }
        if (!create) return null // Never generate a replacement while decrypting persisted work.
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .build())
        }.generateKey()
    }

    fun encrypt(token: String?, downloadId: String): String? = cipher.encrypt(token, downloadId)
    fun decrypt(stored: String?, downloadId: String): String? = cipher.decrypt(stored, downloadId)
}
