package com.taskthread.app

import android.database.sqlite.SQLiteDatabase
import android.net.Uri
import android.os.Build
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.taskthread.app.specs.NativeKnowledgeVaultSpec
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.atomic.AtomicReference

@ReactModule(name = NativeKnowledgeVaultSpec.NAME)
class KnowledgeVaultModule(private val context: ReactApplicationContext) :
  NativeKnowledgeVaultSpec(context) {
  private val worker = Executors.newSingleThreadExecutor()
  private var searchable = false
  private val database = lazy {
    val file = File(context.noBackupFilesDir, "knowledge-v1.db")
    // Never use the default corruption handler, which silently deletes the library.
    val db = SQLiteDatabase.openDatabase(file.path, null,
      SQLiteDatabase.CREATE_IF_NECESSARY or SQLiteDatabase.NO_LOCALIZED_COLLATORS,
      { throw IllegalStateException("Library damaged") })
    try {
      db.execSQL("CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY AUTOINCREMENT, section TEXT NOT NULL, ref TEXT NOT NULL, payload TEXT NOT NULL, UNIQUE(section,ref))")
      db.execSQL("CREATE INDEX IF NOT EXISTS item_page ON items(section,id)")
      // The record store stays usable on builds of SQLite without FTS4.
      try {
        db.beginTransaction()
        try {
          val fresh = db.version == 0
          if (fresh) db.execSQL("DROP TABLE IF EXISTS passages")
          db.execSQL("CREATE VIRTUAL TABLE IF NOT EXISTS passages USING fts4(body,tokenize=unicode61)")
          if (fresh) {
            db.rawQuery("SELECT id,ref,payload FROM items WHERE section='book' AND (ref LIKE 'Note:%' OR ref LIKE 'Story:%')", null).use {
              while (it.moveToNext()) index(db,it.getLong(0),it.getString(1),it.getString(2))
            }
            db.version = 1
          }
          db.setTransactionSuccessful()
        } finally { db.endTransaction() }
        searchable = true
      } catch (_: android.database.sqlite.SQLiteException) {
        // If the tokenizer becomes available later, rebuild from current rows.
        db.version = 0
      }
      db
    } catch (e: Exception) {
      db.close()
      throw e
    }
  }

  private fun index(db: SQLiteDatabase, id: Long, key: String, raw: String) {
    val item = JSONObject(raw)
    val body = if (key.startsWith("Note:")) item.getString("text")
      else item.getString("title") + " " + item.getString("summary")
    db.execSQL("INSERT INTO passages(docid,body) VALUES (?,?)", arrayOf(id, body))
  }

  private fun perform(promise: Promise, body: () -> Any) {
    worker.execute {
      try {
        promise.resolve(body())
      } catch (_: Exception) {
        promise.reject("E_LIBRARY", "Could not complete the local library operation.")
      }
    }
  }

  override fun page(section: String, after: Double, promise: Promise) = perform(promise) {
    val result = JSONArray()
    var size = 0
    database.value.rawQuery("SELECT id,ref,payload FROM items WHERE section=? AND id>? ORDER BY id LIMIT 500",
      arrayOf(section, after.toLong().toString())).use { cursor ->
      while (size < 256000 && cursor.moveToNext()) {
        val payload = cursor.getString(2)
        result.put(JSONArray().put(cursor.getLong(0)).put(cursor.getString(1)).put(payload))
        size += payload.length
      }
    }
    result.toString()
  }

  // Metadata, updated records and their full text search entries change together.
  override fun commit(changes: String, promise: Promise) = perform(promise) {
    val db = database.value
    val batch = JSONArray(changes)
    db.beginTransaction()
    try {
      for (i in 0 until batch.length()) {
        val patch = batch.getJSONObject(i)
        val section = patch.getString("section")
        require(section == "book" || section == "reading")
        val remove = patch.getJSONArray("remove")
        val put = patch.getJSONArray("put")
        fun drop(key: String) {
          val args = arrayOf(section, key)
          if (searchable && section == "book") db.execSQL("DELETE FROM passages WHERE docid=(SELECT id FROM items WHERE section=? AND ref=?)", args)
          db.delete("items", "section=? AND ref=?", args)
        }
        for (j in 0 until remove.length()) drop(remove.getString(j))
        db.compileStatement("INSERT INTO items(section,ref,payload) VALUES (?,?,?)").use { insert ->
          for (j in 0 until put.length()) {
            val record = put.getJSONArray(j)
            val key = record.getString(0)
            val raw = record.getString(1)
            drop(key)
            insert.bindString(1, section)
            insert.bindString(2, key)
            insert.bindString(3, raw)
            val id = insert.executeInsert()
            check(id > 0)
            if (searchable && section == "book" && (key.startsWith("Note:") || key.startsWith("Story:")))
              index(db,id,key,raw)
          }
        }
        db.rawQuery("SELECT count(*) FROM items WHERE section=?", arrayOf(section)).use {
          check(it.moveToFirst() && it.getInt(0) == patch.getInt("count"))
        }
      }
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
    true
  }

  override fun matches(words: String, promise: Promise) = perform(promise) {
    val db = database.value
    check(searchable)
    val tokens = Regex("[\\p{L}\\p{N}]+").findAll(words.take(512))
      .map { it.value.lowercase() }.distinct().take(24).toList()
    val hits = JSONArray()
    if (tokens.isNotEmpty()) {
      val predicate = tokens.joinToString(" OR ") { "\"$it*\"" }
      db.rawQuery("SELECT items.ref FROM passages JOIN items ON items.id=passages.docid WHERE passages MATCH ?",
        arrayOf(predicate)).use { cursor ->
        while (cursor.moveToNext()) hits.put(cursor.getString(0))
      }
    }
    hits.toString()
  }

  override fun encryptArchive(payload: String, passphrase: String, promise: Promise) = perform(promise) {
    val bytes = KnowledgeArchive.seal(payload, passphrase)
    val output = File.createTempFile("thread-", ".ttbackup", context.cacheDir)
    try {
      output.writeBytes(bytes)
      output.absolutePath
    } catch (e: Exception) {
      output.delete()
      throw e
    }
  }

  override fun decryptArchive(uri: String, passphrase: String, promise: Promise) = perform(promise) {
    val selected = Uri.parse(uri)
    require(selected.scheme == "content")
    context.contentResolver.openInputStream(selected)!!.use {
      KnowledgeArchive.open(it, passphrase)
    }
  }

  // Keep network and key derivation off the SQLite queue. Only one transfer
  // can hold the current user's credentials at a time.
  private val cloudWorker = Executors.newSingleThreadExecutor()
  private val cloudClient by lazy { personalCloudClient(feedClient()) }
  private val transfer = AtomicReference<CloudFile?>()

  private fun cloud(promise: Promise, task: (CloudFile) -> Any) {
    if (Build.VERSION.SDK_INT < 26) {
      promise.reject("E_UNSUPPORTED", "Cloud sync requires Android 8 or later.")
      return
    }
    val file = CloudFile(cloudClient)
    if (!transfer.compareAndSet(null, file)) {
      promise.reject("E_CONFLICT", "Another transfer is in progress.")
      return
    }
    try {
      cloudWorker.execute {
        try {
          val value = task(file)
          if (!transfer.compareAndSet(file, null)) throw CloudError("E_NETWORK")
          promise.resolve(value)
        } catch (error: Exception) {
          transfer.compareAndSet(file, null)
          // Never forward an underlying exception that might contain a URL.
          promise.reject((error as? CloudError)?.code ?: "E_NETWORK", "Could not sync the encrypted file.")
        }
      }
    } catch (_: RejectedExecutionException) {
      transfer.compareAndSet(file, null)
      promise.reject("E_NETWORK", "Sync was stopped.")
    }
  }

  override fun cloudRead(url: String, username: String, password: String, passphrase: String,
                         promise: Promise) = cloud(promise) { file ->
    val (etag, payload) = file.read(url, username, password, passphrase)
    JSONObject().put("etag", etag).put("payload", payload).toString()
  }

  override fun cloudWrite(url: String, username: String, password: String, passphrase: String,
                          etag: String, payload: String, promise: Promise) = cloud(promise) { file ->
    file.write(url, username, password, passphrase, etag, payload)
  }

  override fun cloudCancel(promise: Promise) {
    transfer.getAndSet(null)?.cancel()
    promise.resolve(true)
  }

  override fun invalidate() {
    transfer.getAndSet(null)?.cancel()
    cloudWorker.shutdown()
    worker.execute { if (database.isInitialized()) database.value.close() }
    worker.shutdown()
    super.invalidate()
  }
}

class KnowledgeVaultPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == NativeKnowledgeVaultSpec.NAME) KnowledgeVaultModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(NativeKnowledgeVaultSpec.NAME to ReactModuleInfo(
      NativeKnowledgeVaultSpec.NAME, KnowledgeVaultModule::class.java.name,
      canOverrideExistingModule = false, needsEagerInit = false,
      isCxxModule = false, isTurboModule = true,
    ))
  }
}
