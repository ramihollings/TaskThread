package com.taskthread.app.mail

import android.content.Intent
import android.net.Uri
import android.os.Build
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.taskthread.app.specs.NativeMailboxSpec
import jakarta.mail.AuthenticationFailedException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

@ReactModule(name = NativeMailboxSpec.NAME)
class MailboxModule(private val context: ReactApplicationContext) : NativeMailboxSpec(context) {
  private val worker = Executors.newSingleThreadExecutor()
  private val deadline = Executors.newSingleThreadScheduledExecutor()
  private val active = AtomicReference<MailReader?>(null)

  override fun getName() = NativeMailboxSpec.NAME

  override fun read(host: String, address: String, password: String, promise: Promise) {
    val reader = MailReader()
    if (!active.compareAndSet(null, reader)) {
      promise.reject("E_BUSY", "A mailbox check is already running.")
      return
    }
    worker.execute {
      val timeout = deadline.schedule({ reader.cancel() }, 45, TimeUnit.SECONDS)
      try {
        val items = reader.read(host, address, password, Build.VERSION.SDK_INT >= 29)
        val result = Arguments.createArray()
        items.forEach { (id, item) ->
          result.pushMap(Arguments.createMap().apply {
            putString("id", id)
            putString("title", item.title)
            putString("sender", item.sender)
            putString("text", item.text)
            putDouble("date", item.date.toDouble())
            putBoolean("newsletter", item.newsletter)
          })
        }
        promise.resolve(result)
      } catch (_: AuthenticationFailedException) {
        promise.reject("E_AUTH", "The mail provider rejected this sign-in.")
      } catch (_: Exception) {
        // A provider's exception can contain server text, mail content or credentials.
        promise.reject("E_MAIL", "Unable to check mail securely.")
      } catch (_: LinkageError) {
        promise.reject("E_MODULE", "Mail is unavailable on this device.")
      } finally {
        timeout.cancel(false)
        reader.cancel()
        active.compareAndSet(reader, null)
      }
    }
  }

  override fun cancel() { active.get()?.cancel() }

  override fun invalidate() {
    cancel()
    worker.shutdownNow()
    deadline.shutdownNow()
    super.invalidate()
  }

  // Only the installed mail app can send. No message body, attachment or secret leaves here.
  override fun compose(address: String, subject: String, body: String, promise: Promise) {
    try {
      require(address.isEmpty() || validMailAddress(address))
      val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:" + Uri.encode(address, "@")))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (subject.isNotBlank()) {
        intent.putExtra(Intent.EXTRA_SUBJECT, subject.take(250).replace(Regex("""[\p{Cc}\p{Cf}]"""), " "))
      }
      if (body.isNotEmpty()) intent.putExtra(Intent.EXTRA_TEXT, body.take(12000))
      context.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }
}

class MailboxPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == NativeMailboxSpec.NAME) MailboxModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    val name = NativeMailboxSpec.NAME
    mapOf(name to ReactModuleInfo(name, MailboxModule::class.java.name, false, false, false, true))
  }
}
