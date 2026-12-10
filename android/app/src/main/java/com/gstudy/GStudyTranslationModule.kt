// T25 on-device bridge for pinned com.google.mlkit:translate:17.0.3.
// SDK integration is authorized; compile, model and quality gates remain separate.
package com.gstudy

import android.os.SystemClock
import android.util.Log
import com.google.mlkit.common.MlKitException
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.common.LifecycleState
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.TranslateRemoteModel
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.Translator
import com.google.mlkit.nl.translate.TranslatorOptions
import com.google.android.gms.tasks.Task
import java.util.concurrent.Executors
import org.json.JSONObject

/** One worker and one resident translator. SDK task completion owns the native
 * busy flag; a canceled JS callback cannot close an executing translator early.
 */
class GStudyTranslationModule(private val context: ReactApplicationContext) : NativeGStudyTranslationSpec(context) {
  private val worker = Executors.newSingleThreadExecutor()
  private val manager = RemoteModelManager.getInstance()
  private val vietnamese = TranslateRemoteModel.Builder(TranslateLanguage.VIETNAMESE).build()
  private var translator: Translator? = null
  private var direction: String? = null
  private var busy = false
  private var downloading = false
  private var downloadTicket = 0L
  private val progress = TranslationDownloadProgress(context)
  private var sdkTasks = 0
  @Volatile private var invalidated = false

  override fun getName() = NAME

  private fun execute(promise: Promise, work: () -> Unit) {
    if (invalidated) { promise.reject("unsupported", "Translation unavailable"); return }
    try {
      worker.execute {
        try {
          if (invalidated) promise.reject("unsupported", "Translation unavailable") else work()
        } catch (_: Exception) {
          busy = false
          promise.reject("modelError", "Translation operation failed")
        }
      }
    } catch (_: java.util.concurrent.RejectedExecutionException) {
      promise.reject("unsupported", "Translation unavailable")
    }
  }

  private fun closeTranslator() {
    translator?.close()
    translator = null
    direction = null
  }

  private fun releaseInvalidated() {
    if (invalidated && !busy && sdkTasks == 0) {
      closeTranslator()
      worker.shutdown()
    }
  }

  private fun <T> observe(task: Task<T>, promise: Promise, complete: (Task<T>) -> Unit) {
    sdkTasks++
    task.addOnCompleteListener(worker) { result ->
      try { complete(result) }
      catch (_: Exception) {
        busy = false
        closeTranslator()
        promise.reject("modelError", "Translation operation failed")
      } finally {
        sdkTasks--
        releaseInvalidated()
      }
    }
  }

  override fun status(promise: Promise) = execute(promise) {
    observe(manager.isModelDownloaded(vietnamese), promise) { task ->
        if (!task.isSuccessful) promise.reject("modelError", "Translation status unavailable")
        else {
          val json = JSONObject().put("supported", !invalidated).put("ready", !invalidated && task.result == true)
            .put("model", "com.google.mlkit:translate:17.0.3:vi:revision-unknown")
          if (downloading && task.result != true) progress.appendTo(json)
          promise.resolve(json.toString())
        }
      }
  }

  override fun download(allowCellular: Boolean, promise: Promise) = execute(promise) {
    if (busy) { promise.reject("busy", "Translation is busy"); return@execute }
    prepareDownload(allowCellular, promise)
  }

  override fun restartDownload(allowCellular: Boolean, promise: Promise) = execute(promise) {
    if (busy && !downloading) { promise.reject("busy", "Translation is busy"); return@execute }
    prepareDownload(allowCellular, promise)
  }

  /** Explicit user download repairs the SDK's stale request through its public
   * deletion API only when its own registry says the model is absent. Installed
   * models are reused. Ticket fencing stops a late old callback clearing a new job.
   */
  private fun prepareDownload(allowCellular: Boolean, promise: Promise) {
    val ticket = ++downloadTicket
    val began = SystemClock.elapsedRealtime()
    busy = true
    downloading = true
    closeTranslator()
    fun finish(error: Exception? = null) {
      if (ticket != downloadTicket) { promise.reject("cancelled", "Translation download superseded"); return }
      busy = false
      downloading = false
      val code = (error as? MlKitException)?.errorCode ?: 0
      val cause = error?.cause?.javaClass?.simpleName ?: "none"
      // No URL, token, source text, translation, model file or user identifiers.
      Log.i(NAME, "download settled ms=${SystemClock.elapsedRealtime() - began} sdkCode=$code cause=$cause success=${error == null}")
      if (error != null || invalidated) promise.reject("downloadFailed", "Translation model download failed")
      else promise.resolve(null)
    }
    Log.i(NAME, "download preparing allowMetered=$allowCellular")
    observe(manager.isModelDownloaded(vietnamese), promise) { ready ->
      if (ticket != downloadTicket) { promise.reject("cancelled", "Translation download superseded"); return@observe }
      if (!ready.isSuccessful) { finish(ready.exception ?: IllegalStateException()); return@observe }
      Log.i(NAME, "download registry ready=${ready.result == true}")
      if (ready.result == true) { finish(); return@observe }
      // Translate 17.0.3 deleteDownloadedModel cancels its pending loader/download
      // before deleting an absent model. Do not call SDK internals or touch files.
      observe(manager.deleteDownloadedModel(vietnamese), promise) { cleared ->
        if (ticket != downloadTicket) { promise.reject("cancelled", "Translation download superseded"); return@observe }
        if (!cleared.isSuccessful) { finish(cleared.exception ?: IllegalStateException()); return@observe }
        Log.i(NAME, "download SDK reset completed")
        progress.begin()
        val conditions = DownloadConditions.Builder().apply { if (!allowCellular) requireWifi() }.build()
        Log.i(NAME, "download SDK request started")
        observe(manager.download(vietnamese, conditions), promise) { task ->
          finish(if (task.isSuccessful) null else task.exception ?: IllegalStateException())
        }
      }
    }
  }

  override fun remove(promise: Promise) = execute(promise) {
    if (busy) { promise.reject("busy", "Translation is busy"); return@execute }
    busy = true
    closeTranslator()
    // English is built in. Never inspect/copy SDK-owned model files.
    observe(manager.deleteDownloadedModel(vietnamese), promise) { task ->
      busy = false
      if (!task.isSuccessful || invalidated) promise.reject("modelError", "Translation model removal failed")
      else promise.resolve(null)
    }
  }

  override fun translate(text: String, sourceLanguage: String, targetLanguage: String, promise: Promise) = execute(promise) {
    val validPair = setOf(sourceLanguage, targetLanguage) == setOf("en", "vi")
    if (!validPair || text.isBlank()) { promise.reject("invalidInput", "Invalid translation input"); return@execute }
    if (text.length > 2000) { promise.reject("tooLong", "Translation input exceeds bounds"); return@execute }
    if (context.lifecycleState != LifecycleState.RESUMED) { promise.reject("unsupported", "Translation unavailable"); return@execute }
    if (busy) { promise.reject("busy", "Translation is busy"); return@execute }
    busy = true
    observe(manager.isModelDownloaded(vietnamese), promise) { ready ->
      if (!ready.isSuccessful || ready.result != true || invalidated || context.lifecycleState != LifecycleState.RESUMED) {
        busy = false
        promise.reject("modelMissing", "Translation model missing or unavailable")
      } else {
        try {
          val nextDirection = "$sourceLanguage:$targetLanguage"
          if (direction != nextDirection || translator == null) {
            closeTranslator()
            translator = Translation.getClient(TranslatorOptions.Builder()
              .setSourceLanguage(sourceLanguage).setTargetLanguage(targetLanguage).build())
            direction = nextDirection
          }
          // Never call downloadModelIfNeeded in the inference path.
          observe(translator!!.translate(text), promise) { result ->
            busy = false
            if (!result.isSuccessful || invalidated) {
              closeTranslator()
              promise.reject("modelError", "Translation failed")
            } else {
              val output = result.result
              if (output.isNullOrBlank() || output.length > 8000) promise.reject("invalidResponse", "Invalid translation output")
              else promise.resolve(output)
            }
          }
        } catch (_: Exception) {
          busy = false
          closeTranslator()
          promise.reject("modelError", "Translation failed")
        }
      }
    }
  }

  override fun close(promise: Promise) = execute(promise) {
    if (busy) promise.reject("busy", "Translation is busy")
    else { closeTranslator(); promise.resolve(null) }
  }

  override fun invalidate() {
    invalidated = true
    // Queued SDK completions must still settle. Shutdown only once their worker drains.
    try { worker.execute { releaseInvalidated() } }
    catch (_: java.util.concurrent.RejectedExecutionException) { /* Already drained. */ }
    super.invalidate()
  }

  companion object { const val NAME = "GStudyTranslation" }
}
