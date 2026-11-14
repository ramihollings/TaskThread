// JVM codec substitute only. Android's Base64 is used on-device (available before API 26).
package android.util
object Base64 {
    const val NO_WRAP = 2
    @Suppress("UNUSED_PARAMETER")
    fun encodeToString(bytes: ByteArray, flags: Int): String = java.util.Base64.getEncoder().encodeToString(bytes)
    @Suppress("UNUSED_PARAMETER")
    fun decode(value: String, flags: Int): ByteArray = java.util.Base64.getDecoder().decode(value)
}
