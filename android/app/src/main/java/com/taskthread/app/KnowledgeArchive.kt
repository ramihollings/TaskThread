package com.taskthread.app

import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/** Versioned offline archive. Android 8+ provides PBKDF2WithHmacSHA256. */
internal object KnowledgeArchive {
  // The five-byte file kind is included in the authenticated header. An
  // encrypted backup can never be opened as a cloud file or vice versa.
  enum class Kind(val magic: String, val limit: Int) {
    BACKUP("TTKB1", 16 * 1024 * 1024),
    SYNC("TTKS1", 4 * 1024 * 1024);

    val maxBytes get() = limit + HEADER + 16
  }
  private const val HEADER = 5 + 16 + 12

  fun seal(json: String, passphrase: String): ByteArray = seal(json.toByteArray(), passphrase, Kind.BACKUP)

  fun seal(body: ByteArray, passphrase: String, kind: Kind): ByteArray {
    require(body.size in 1..kind.limit)
    val header = kind.magic.toByteArray() + ByteArray(28).also { SecureRandom().nextBytes(it) }
    return header + cipher(Cipher.ENCRYPT_MODE, passphrase, header).doFinal(body)
  }

  fun open(input: InputStream, passphrase: String): String {
    val output = ByteArrayOutputStream()
    val chunk = ByteArray(16384)
    while (true) {
      val read = input.read(chunk)
      if (read < 0) break
      require(read > 0 && output.size() + read <= Kind.BACKUP.maxBytes)
      output.write(chunk, 0, read)
    }
    return open(output.toByteArray(), passphrase, Kind.BACKUP)
  }

  fun open(bytes: ByteArray, passphrase: String, kind: Kind): String {
    require(bytes.size > HEADER + 16 && bytes.size <= kind.maxBytes)
    require(bytes.copyOf(kind.magic.length).contentEquals(kind.magic.toByteArray()))
    return String(cipher(Cipher.DECRYPT_MODE, passphrase, bytes.copyOf(HEADER))
      .doFinal(bytes, HEADER, bytes.size - HEADER), Charsets.UTF_8)
  }

  private fun cipher(mode: Int, passphrase: String, header: ByteArray): Cipher {
    require(passphrase.length in 12..256)
    val kdf = PBEKeySpec(passphrase.toCharArray(), header.copyOfRange(5,21), 600000, 256)
    val key = try {
      SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(kdf).encoded
    } finally {
      kdf.clearPassword()
    }
    return try {
      Cipher.getInstance("AES/GCM/NoPadding").apply {
        init(mode, SecretKeySpec(key,"AES"), GCMParameterSpec(128, header.copyOfRange(21,HEADER)))
        updateAAD(header)
      }
    } finally {
      key.fill(0)
    }
  }
}
