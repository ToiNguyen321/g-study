package com.gstudy

import android.os.Build
import android.system.Os
import android.system.OsConstants
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.common.LifecycleState
import java.io.File
import java.nio.ByteBuffer
import java.nio.charset.CodingErrorAction
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong
import org.json.JSONObject

/** One serial worker owns decode/model/scoring/teardown. Backgrounding fences
 * publication even if the platform codec or ORT cannot interrupt its active call.
 */
class GStudyPronunciationModule(private val context: ReactApplicationContext) : NativeGStudyPronunciationSpec(context), LifecycleEventListener {
  private val worker = Executors.newSingleThreadExecutor()
  private val epoch = AtomicLong(0)
  @Volatile private var invalidated = false
  @Volatile private var foreground = context.lifecycleState == LifecycleState.RESUMED
  private var core: PronunciationNativeCore? = null
  init { context.addLifecycleEventListener(this) }
  override fun getName() = NAME
  override fun onHostResume() { foreground = true }
  override fun onHostPause() { foreground = false; epoch.incrementAndGet() }
  override fun onHostDestroy() { foreground = false; epoch.incrementAndGet() }

  private fun execute(promise: Promise, task: () -> Unit) {
    if (invalidated) { promise.reject("unsupported", "Pronunciation unavailable"); return }
    try {
      worker.execute {
        if (invalidated) { promise.reject("unsupported", "Pronunciation unavailable"); return@execute }
        try { task() } catch (_: Throwable) { promise.reject("engineError", "Pronunciation operation failed") }
      }
    } catch (_: java.util.concurrent.RejectedExecutionException) { promise.reject("unsupported", "Pronunciation unavailable") }
  }
  // Older libraries may load successfully but lack the revision JNI symbol.
  private fun engineVersion(): String? {
    if (Build.SUPPORTED_ABIS.firstOrNull() != "arm64-v8a") return null
    return try {
      val worker = core ?: PronunciationNativeCore().also { core = it }
      "pronunciada-${worker.revision()}"
    } catch (_: LinkageError) { null }
  }
  private fun supported() = engineVersion() != null
  override fun status(promise: Promise) = execute(promise) {
    val version = engineVersion()
    promise.resolve(JSONObject().put("supported", version != null).put("engineVersion", version ?: "").toString())
  }
  override fun createJobId(promise: Promise) { promise.resolve(java.util.UUID.randomUUID().toString()) }
  override fun validatePack(directory: String, promise: Promise) = execute(promise) {
    if (!supported()) { promise.reject("unsupported", "Pronunciation unavailable"); return@execute }
    val captured = epoch.get()
    require(foreground && Regex("(stage|model)_pronunciation-en_[a-f0-9]{32}").matches(directory))
    val root = File(context.noBackupFilesDir.canonicalFile, "offline-models")
    val folder = File(root, directory)
    require(root.canonicalFile == root.absoluteFile && folder.canonicalFile == folder.absoluteFile && folder.isDirectory)
    val model = verifiedFile(folder, "model.onnx", 52323977L, "b1daf6225cd93a792c7ea2b7159eb8fed11945a38a0af4deaabea06884228308")
    val bundle = verifiedFile(folder, "pronunciada-en.bin", 8930528L, "54b02d86523bcd26d099c570be59d9f4b4bf528fd1be27da49534065525b5415")
    if (!foreground || epoch.get() != captured) { promise.reject("cancelled", "Pronunciation cancelled"); return@execute }
    if (!requireNotNull(core).validate(model.path, bundle.path)) { promise.reject("modelMissing", "Pronunciation resource unavailable"); return@execute }
    if (!foreground || epoch.get() != captured) { promise.reject("cancelled", "Pronunciation cancelled"); return@execute }
    promise.resolve(null)
  }
  override fun readFrontend(generation: String, promise: Promise) = execute(promise) {
    require(Regex("model_pronunciation-en_[a-f0-9]{32}").matches(generation))
    val root = File(context.noBackupFilesDir.canonicalFile, "offline-models")
    val folder = File(root, generation)
    require(root.canonicalFile == root.absoluteFile && folder.canonicalFile == folder.absoluteFile && folder.isDirectory)
    val lex = verifiedFile(folder, "en.lex.tsv", 3443388L, "204ca59b5ed927da0ebf7335173db84151b605ea833110d6a1309b5b4acab546")
    val lts = verifiedFile(folder, "en.lts.tsv", 290562L, "7de9d7556e3505757de4ef01005047c1f58b050f3603c9b78732db10f896ef5e")
    promise.resolve(JSONObject().put("lexicon", lex.readText()).put("lts", lts.readText()).toString())
  }
  private fun exactLong(input: JSONObject, key: String): Long {
    val raw = input.get(key)
    require(raw is Number && raw.toDouble().isFinite() && raw.toDouble() == raw.toLong().toDouble())
    return raw.toLong()
  }
  private fun verifiedFile(root: File, name: String, bytes: Long, expectedHash: String): File {
    val file = File(root, name)
    require(file.canonicalFile == file.absoluteFile)
    val info = Os.lstat(file.path)
    require((info.st_mode and OsConstants.S_IFMT) == OsConstants.S_IFREG && info.st_size == bytes)
    val hash = MessageDigest.getInstance("SHA-256")
    var length = 0L
    file.inputStream().use { stream ->
      val buffer = ByteArray(32768)
      while (true) { val count = stream.read(buffer); if (count < 0) break; length += count; require(length <= bytes); hash.update(buffer, 0, count) }
    }
    require(length == bytes && hash.digest().joinToString("") { "%02x".format(it) } == expectedHash)
    return file
  }
  override fun score(requestJson: String, promise: Promise) = execute(promise) {
    if (!supported()) { promise.reject("unsupported", "Pronunciation unavailable"); return@execute }
    if (!foreground) { promise.reject("cancelled", "Pronunciation cancelled"); return@execute }
    val captured = epoch.get()
    require(requestJson.toByteArray(Charsets.UTF_8).size <= 140 * 1024)
    val input = JSONObject(requestJson)
    val generation = input.getString("generation")
    require(Regex("model_pronunciation-en_[a-f0-9]{32}").matches(generation))
    val root = File(context.noBackupFilesDir.canonicalFile, "offline-models")
    require(root.canonicalFile == root.absoluteFile && root.isDirectory)
    val active = File(root, "active_pronunciation-en")
    require(active.canonicalFile == active.absoluteFile && active.isFile && active.length() <= 128)
    if (active.readText() != generation) { promise.reject("stale", "Pronunciation resource changed"); return@execute }
    val folder = File(root, generation)
    require(folder.canonicalFile == folder.absoluteFile && folder.isDirectory)
    val model = verifiedFile(folder, "model.onnx", 52323977L, "b1daf6225cd93a792c7ea2b7159eb8fed11945a38a0af4deaabea06884228308")
    val bundle = verifiedFile(folder, "pronunciada-en.bin", 8930528L, "54b02d86523bcd26d099c570be59d9f4b4bf528fd1be27da49534065525b5415")
    val target = input.getString("targetJson").toByteArray(Charsets.UTF_8)
    require(target.size in 1..(128 * 1024))
    if (!foreground || epoch.get() != captured) { promise.reject("cancelled", "Pronunciation cancelled"); return@execute }
    val decoded = try { PronunciationRecordingDecoder.decode(File(context.noBackupFilesDir.canonicalFile, "recordings"),
      input.getString("fileId"), exactLong(input, "byteLength"), input.getString("checksum"), exactLong(input, "expectedDurationMs")) }
      catch (_: Exception) { promise.reject("engineError", "Recording could not be decoded or verified"); return@execute }
    if (!foreground || epoch.get() != captured) { promise.reject("cancelled", "Pronunciation cancelled"); return@execute }
    val bytes = requireNotNull(core).score(model.path, bundle.path, decoded.samples, decoded.sampleRate, target)
    if (!foreground || epoch.get() != captured || active.readText() != generation) { promise.reject("cancelled", "Pronunciation cancelled"); return@execute }
    require(bytes.size <= 128 * 1024)
    val json = Charsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString()
    promise.resolve(JSONObject().put("json", json).put("durationMs", decoded.durationMs).toString())
  }
  // Each JNI call owns its scorer through RAII. Reaching this queued method
  // guarantees the previous scorer/PCM have been released before JS drops its lease.
  override fun close(promise: Promise) = execute(promise) { promise.resolve(null) }
  override fun invalidate() {
    invalidated = true; foreground = false; epoch.incrementAndGet()
    context.removeLifecycleEventListener(this)
    worker.shutdown()
    super.invalidate()
  }
  companion object {
    const val NAME = "GStudyPronunciation"
  }
}
