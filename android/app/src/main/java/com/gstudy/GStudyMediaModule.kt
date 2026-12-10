package com.gstudy

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaMetadataRetriever
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.system.Os
import android.system.OsConstants
import android.util.AtomicFile
import android.util.Base64
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.MessageDigest
import java.util.UUID
import java.util.zip.GZIPInputStream
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection
import org.json.JSONObject

class GStudyMediaModule(private val context: ReactApplicationContext) :
  NativeGStudyMediaSpec(context), LifecycleEventListener, ActivityEventListener {
  private val directory = File(context.noBackupFilesDir, "reference-audio")
  private val recordingDirectory = File(context.noBackupFilesDir, "recordings")
  private val io = Executors.newSingleThreadExecutor()
  private val modelIo = Executors.newSingleThreadExecutor()
  private val modelFiles = GStudyOfflineModelFiles(context)
  private val thread = HandlerThread("GStudyAudio").apply { start() }
  private val playback = Handler(thread.looper)
  private val manager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private val attributes = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_MEDIA)
    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
    .build()
  private var player: MediaPlayer? = null
  private var owner: String? = null
  private var speed = 1f
  private var ended = false
  private var pendingSeek: Int? = null
  private var focused = false
  @Volatile private var foreground = true
  private data class Capture(
    val session: String, val id: String, val temporary: File,
    val startedAt: Long, var recorder: MediaRecorder?,
  )
  private var capture: Capture? = null
  private var pendingExport: Pair<Promise, ByteArray>? = null
  private var pendingImport: Promise? = null
  private var pendingVocabulary = false
  @Volatile private var dictionaryConnection: HttpsURLConnection? = null
  @Volatile private var dictionaryCanceled = false
  @Volatile private var dictionaryBusy = false
  private val dictionaryIo = Executors.newSingleThreadExecutor()
  private val learningIo = Executors.newSingleThreadExecutor()
  @Volatile private var learningConnection: HttpsURLConnection? = null
  @Volatile private var learningRequest: String? = null
  @Volatile private var learningCanceled = false
  @Volatile private var learningBytes = 0L
  private val connectivity = context.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
  private var learningNetwork: android.net.ConnectivityManager.NetworkCallback? = null
  private val focusListener = AudioManager.OnAudioFocusChangeListener { change ->
    if (change < 0) playback.post {
      cancelCapture()
      player?.let { if (it.isPlaying) it.pause() }
      abandonFocus()
    }
  }
  private val focusRequest = if (Build.VERSION.SDK_INT >= 26) {
    AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
      .setAudioAttributes(attributes)
      .setWillPauseWhenDucked(true)
      .setOnAudioFocusChangeListener(focusListener, playback)
      .build()
  } else null

  init {
    context.addLifecycleEventListener(this)
    context.addActivityEventListener(this)
  }

  private companion object {
    const val MAX_BYTES = 3 * 1024 * 1024
    const val RECORDING_MAX_BYTES = 2 * 1024 * 1024
    const val BACKUP_MAX_BYTES = 100 * 1024 * 1024
    const val RECORDING_LIMIT = 60_000
    const val EXPORT_BACKUP_REQUEST = 4101
    const val PICK_BACKUP_REQUEST = 4102
    val filePattern = Regex("[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}")
    val backupFilenamePattern = Regex("[a-zA-Z0-9._-]{1,120}\\.zip")
  }

  private fun file(id: String): File {
    require(filePattern.matches(id))
    return File(directory, "$id.wav")
  }

  private fun recordingFile(id: String): File {
    require(filePattern.matches(id))
    return File(recordingDirectory, "$id.m4a")
  }

  private fun checksum(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

  override fun put(base64: String, promise: Promise) {
    io.execute {
      try {
        require(base64.length <= (MAX_BYTES / 3) * 4)
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        require(bytes.size in 44..MAX_BYTES)
        check(directory.isDirectory || directory.mkdirs())
        val id = UUID.randomUUID().toString()
        val stored = AtomicFile(file(id))
        val stream = stored.startWrite()
        try {
          stream.write(bytes)
          stored.finishWrite(stream)
        } catch (error: Exception) {
          stored.failWrite(stream)
          throw error
        }
        check(stored.baseFile.length() == bytes.size.toLong())
        promise.resolve(JSONObject().put("fileId", id).put("checksum", checksum(bytes)).toString())
      } catch (_: Exception) {
        promise.reject("storage", "Audio file could not be saved")
      }
    }
  }

  override fun matches(fileId: String, length: Double, expectedChecksum: String, promise: Promise) {
    io.execute {
      try {
        val stored = file(fileId)
        promise.resolve(stored.isFile && length in 44.0..MAX_BYTES.toDouble() &&
          length == stored.length().toDouble() && checksum(stored.readBytes()) == expectedChecksum)
      } catch (_: Exception) {
        promise.reject("storage", "Audio file could not be checked")
      }
    }
  }

  // Only personal audio roots are removed; downloaded offline-models/dictionaries stay intact.
  override fun clearUserMedia(promise: Promise) {
    playback.post {
      cancelCapture()
      releasePlayer()
      io.execute {
        try {
          for (root in listOf(directory, recordingDirectory)) {
            check(root.canonicalFile.parentFile == context.noBackupFilesDir.canonicalFile)
            check(!root.exists() || root.deleteRecursively())
          }
          promise.resolve(null)
        } catch (_: Exception) {
          promise.reject("storage", "User media cleanup is incomplete")
        }
      }
    }
  }

  override fun remove(fileId: String, promise: Promise) {
    io.execute {
      try {
        val stored = file(fileId)
        AtomicFile(stored).delete()
        check(!stored.exists())
        promise.resolve(null)
      } catch (_: Exception) {
        promise.reject("storage", "Audio file could not be removed")
      }
    }
  }

  override fun load(session: String, fileId: String, promise: Promise) =
    loadFile(session, fileId, false, promise)

  override fun loadRecording(session: String, fileId: String, promise: Promise) =
    loadFile(session, fileId, true, promise)

  private fun loadFile(session: String, fileId: String, recorded: Boolean, promise: Promise) {
    playback.post {
      if (!foreground || capture != null) {
        promise.reject("cancelled", "Audio session is no longer active")
        return@post
      }
      releasePlayer()
      try {
        val source = if (recorded) recordingFile(fileId) else file(fileId)
        if (!source.isFile) {
          promise.reject("missing", "Audio file is missing")
          return@post
        }
        val next = MediaPlayer()
        player = next
        owner = session
        next.setAudioAttributes(attributes)
        next.setDataSource(source.absolutePath)
        next.setOnSeekCompleteListener { if (player === next) pendingSeek = null }
        next.setOnCompletionListener {
          if (player === next) {
            ended = true
            abandonFocus()
          }
        }
        next.setOnErrorListener { _, _, _ ->
          if (player === next) releasePlayer()
          true
        }
        next.prepare()
        check(next.duration > 0)
        promise.resolve(snapshot(next))
      } catch (_: Exception) {
        releasePlayer()
        promise.reject("unavailable", "Audio could not be prepared")
      }
    }
  }

  override fun control(session: String, action: String, value: Double, promise: Promise) {
    playback.post {
      val current = player
      if (!foreground || owner != session || current == null) {
        promise.reject("cancelled", "Audio session is no longer active")
        return@post
      }
      try {
        require(value.isFinite())
        when (action) {
          "play" -> {
            check(requestFocus())
            if (ended) {
              pendingSeek = 0
              current.seekTo(0)
            }
            ended = false
            current.start()
            if (speed != 1f) current.playbackParams = current.playbackParams.setSpeed(speed)
          }
          "pause" -> {
            if (current.isPlaying) current.pause()
            abandonFocus()
          }
          "seek" -> {
            val position = value.coerceIn(0.0, current.duration.toDouble()).toInt()
            pendingSeek = position
            current.seekTo(position)
            ended = position == current.duration
          }
          "speed" -> {
            require(value in 0.749..1.501)
            val snapped = (Math.round(value * 20.0) / 20.0).toFloat()
            if (current.isPlaying) current.playbackParams = current.playbackParams.setSpeed(snapped)
            speed = snapped
          }
          "loop" -> current.isLooping = value == 1.0
          "snapshot" -> Unit
          else -> throw IllegalArgumentException("Unsupported audio action")
        }
        promise.resolve(snapshot(current))
      } catch (_: Exception) {
        if (action == "play") {
          runCatching { if (current.isPlaying) current.pause() }
          abandonFocus()
        }
        promise.reject("unavailable", "Audio action failed")
      }
    }
  }

  override fun stop(session: String, promise: Promise) {
    playback.post {
      if (owner == session) releasePlayer()
      promise.resolve(null)
    }
  }

  override fun queueCapabilities(promise: Promise) {
    promise.resolve(
      JSONObject()
        .put("backgroundQueue", false)
        .put("nowPlaying", false)
        .toString(),
    )
  }

  override fun queueStart(session: String, payloadJson: String, promise: Promise) {
    promise.reject("unavailable", "Background queue playback is not supported on Android")
  }

  override fun queueControl(session: String, action: String, value: Double, promise: Promise) {
    promise.reject("unavailable", "Background queue playback is not supported on Android")
  }

  override fun queueAppend(session: String, itemsJson: String, promise: Promise) {
    promise.reject("unavailable", "Background queue playback is not supported on Android")
  }

  override fun queueStop(session: String, promise: Promise) {
    promise.resolve(null)
  }

  override fun widgetReadPrivacy(promise: Promise) {
    promise.resolve(
      JSONObject()
        .put("supported", false)
        .put("liveActivityEnabled", false)
        .put("liveActivitySupported", false)
        .put("liveActivityAuthorized", false)
        .put("lockContentPersisted", false)
        .put("runtimeGrantActive", false)
        .put("lockContentAllowed", false)
        .put("needsReconfirm", false)
        .put("privacyEpoch", 0)
        .put("appGroupAvailable", false)
        .toString(),
    )
  }

  override fun reviewActivitySync(payloadJson: String, promise: Promise) {
    // ActivityKit has no Android equivalent; scheduled reminders remain available.
    promise.resolve("unsupported")
  }

  override fun widgetSetLiveActivity(enabled: Double, promise: Promise) {
    widgetReadPrivacy(promise)
  }

  override fun widgetSetLockContent(enabled: Double, reconfirmOnly: Double, promise: Promise) {
    widgetReadPrivacy(promise)
  }

  override fun widgetHandleRestore(outcome: String, promise: Promise) {
    widgetReadPrivacy(promise)
  }

  override fun widgetPublishSnapshot(snapshotJson: String, promise: Promise) {
    promise.resolve(JSONObject().put("published", false).put("appGroupAvailable", false).toString())
  }

  override fun widgetUpdateQueueMetadata(metadataJson: String, promise: Promise) {
    promise.resolve(null)
  }

  private fun snapshot(current: MediaPlayer): String =
    JSONObject().put("durationMs", current.duration)
      .put("positionMs", if (ended) current.duration else pendingSeek ?: current.currentPosition)
      .put("playing", current.isPlaying).put("speed", Math.round(speed.toDouble() * 20.0) / 20.0)
      .put("looping", current.isLooping).toString()

  @Suppress("DEPRECATION")
  private fun requestFocus(): Boolean {
    if (focused) return true
    val result = if (Build.VERSION.SDK_INT >= 26 && focusRequest != null) {
      manager.requestAudioFocus(focusRequest)
    } else {
      manager.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
    }
    focused = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
    return focused
  }

  @Suppress("DEPRECATION")
  private fun abandonFocus() {
    if (!focused) return
    focused = false
    if (Build.VERSION.SDK_INT >= 26 && focusRequest != null) {
      manager.abandonAudioFocusRequest(focusRequest)
    } else {
      manager.abandonAudioFocus(focusListener)
    }
  }

  private fun releasePlayer() {
    player?.release()
    player = null
    owner = null
    ended = false
    pendingSeek = null
    speed = 1f
    abandonFocus()
  }

  override fun microphonePermission(promise: Promise) {
    promise.resolve(if (micAllowed()) "granted" else "denied")
  }

  override fun requestMicrophone(promise: Promise) {
    // React Native presents Android's runtime permission prompt from the UI.
    promise.resolve(if (micAllowed()) "granted" else "denied")
  }

  private fun micAllowed() =
    context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

  @Suppress("DEPRECATION")
  override fun recordStart(session: String, promise: Promise) {
    playback.post {
      if (!foreground || capture != null) {
        promise.reject("cancelled", "Recording session is unavailable")
        return@post
      }
      if (!micAllowed()) {
        promise.reject("denied", "Microphone permission is required")
        return@post
      }
      releasePlayer()
      var temporary: File? = null
      var recorder: MediaRecorder? = null
      try {
        check(recordingDirectory.isDirectory || recordingDirectory.mkdirs())
        check(requestFocus())
        val id = UUID.randomUUID().toString()
        val output = File(recordingDirectory, "$id.pending.m4a")
        temporary = output
        val engine = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(context) else MediaRecorder()
        recorder = engine
        engine.apply {
          setAudioSource(MediaRecorder.AudioSource.MIC)
          setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
          setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
          setAudioChannels(1)
          setAudioSamplingRate(44_100)
          setAudioEncodingBitRate(64_000)
          setMaxDuration(RECORDING_LIMIT)
          setOutputFile(output.absolutePath)
          setOnErrorListener { candidate, _, _ ->
            if (capture?.recorder === candidate) cancelCapture()
          }
          setOnInfoListener { candidate, code, _ ->
            val active = capture
            if (active != null && active.recorder === candidate && code == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED) {
              stopCaptureEngine(active, true)
            }
          }
          prepare()
          start()
        }
        capture = Capture(session, id, output, SystemClock.elapsedRealtime(), engine)
        promise.resolve(null)
      } catch (_: Exception) {
        runCatching { recorder?.release() }
        temporary?.delete()
        abandonFocus()
        promise.reject("unavailable", "Recording could not start")
      }
    }
  }

  override fun recordState(session: String, promise: Promise) {
    playback.post {
      val active = capture
      if (active == null || active.session != session) {
        promise.reject("cancelled", "Recording session is no longer active")
        return@post
      }
      val finished = active.recorder == null
      val duration = if (finished) RECORDING_LIMIT.toLong()
        else (SystemClock.elapsedRealtime() - active.startedAt).coerceIn(0, RECORDING_LIMIT.toLong())
      promise.resolve(JSONObject().put("durationMs", duration).put("finished", finished).toString())
    }
  }

  private fun stopCaptureEngine(active: Capture, timed: Boolean) {
    val engine = active.recorder ?: return
    active.recorder = null
    try {
      engine.stop()
    } catch (error: RuntimeException) {
      // The duration limit may have already stopped MediaRecorder. Validate the file before use.
      if (!timed) throw error
    } finally {
      engine.release()
      abandonFocus()
    }
  }

  override fun recordFinish(session: String, promise: Promise) {
    playback.post {
      val active = capture
      if (active == null || active.session != session || !foreground) {
        promise.reject("cancelled", "Recording session is no longer active")
        return@post
      }
      capture = null
      try {
        stopCaptureEngine(active, false)
        val length = active.temporary.length()
        check(length in 1L..RECORDING_MAX_BYTES.toLong())
        val metadata = MediaMetadataRetriever()
        val duration: Long
        try {
          metadata.setDataSource(active.temporary.absolutePath)
          check(metadata.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) == "yes")
          duration = metadata.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0
        } finally {
          metadata.release()
        }
        check(duration in 1L..(RECORDING_LIMIT + 250).toLong())
        val hash = checksum(active.temporary.readBytes())
        val file = recordingFile(active.id)
        check(active.temporary.renameTo(file))
        promise.resolve(JSONObject().put("fileId", active.id).put("byteLength", length)
          .put("durationMs", duration).put("checksum", hash).toString())
      } catch (_: Exception) {
        active.temporary.delete()
        promise.reject("invalidRecording", "Recording is empty or could not be saved")
      }
    }
  }

  private fun cancelCapture() {
    val active = capture ?: return
    capture = null
    runCatching { active.recorder?.release() }
    active.temporary.delete()
    abandonFocus()
  }

  override fun recordCancel(session: String, promise: Promise) {
    playback.post {
      if (capture?.session == session) cancelCapture()
      promise.resolve(null)
    }
  }

  override fun recordingMatches(fileId: String, length: Double, expectedChecksum: String, promise: Promise) {
    io.execute {
      try {
        val stored = recordingFile(fileId)
        promise.resolve(stored.isFile && length in 1.0..RECORDING_MAX_BYTES.toDouble() &&
          length == stored.length().toDouble() && checksum(stored.readBytes()) == expectedChecksum)
      } catch (_: Exception) {
        promise.reject("storage", "Recording file could not be checked")
      }
    }
  }

  override fun readRecording(fileId: String, length: Double, expectedChecksum: String, promise: Promise) {
    io.execute {
      try {
        val stored = recordingFile(fileId)
        if (!stored.isFile) {
          promise.reject("missing", "Recording file is missing")
          return@execute
        }
        check(length in 1.0..RECORDING_MAX_BYTES.toDouble() && stored.length().toDouble() == length)
        // Read at most the declared cap even if a file changes during the read.
        val bytes = stored.inputStream().use { input ->
          val output = ByteArrayOutputStream()
          val buffer = ByteArray(8192)
          while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            check(count <= RECORDING_MAX_BYTES - output.size())
            output.write(buffer, 0, count)
          }
          output.toByteArray()
        }
        check(bytes.size.toDouble() == length && checksum(bytes) == expectedChecksum)
        promise.resolve(Base64.encodeToString(bytes, Base64.NO_WRAP))
      } catch (_: Exception) {
        promise.reject("storage", "Recording file could not be read")
      }
    }
  }

  override fun removeRecording(fileId: String, promise: Promise) {
    io.execute {
      try {
        val stored = recordingFile(fileId)
        check(!stored.exists() || stored.delete())
        promise.resolve(null)
      } catch (_: Exception) {
        promise.reject("storage", "Recording file could not be removed")
      }
    }
  }

  override fun readAudio(
    kind: String, fileId: String, length: Double, expectedChecksum: String, promise: Promise,
  ) {
    io.execute {
      try {
        val recorded = when (kind) {
          "recording" -> true
          "reference" -> false
          else -> throw IllegalArgumentException("Unsupported audio kind")
        }
        val cap = if (recorded) RECORDING_MAX_BYTES else MAX_BYTES
        val min = if (recorded) 1 else 44
        val stored = if (recorded) recordingFile(fileId) else file(fileId)
        if (!stored.isFile) {
          promise.reject("missing", "Audio file is missing")
          return@execute
        }
        check(length in min.toDouble()..cap.toDouble() && stored.length().toDouble() == length)
        val bytes = stored.inputStream().use { input ->
          val output = ByteArrayOutputStream()
          val buffer = ByteArray(8192)
          while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            check(count <= cap - output.size())
            output.write(buffer, 0, count)
          }
          output.toByteArray()
        }
        check(bytes.size.toDouble() == length && checksum(bytes) == expectedChecksum)
        promise.resolve(Base64.encodeToString(bytes, Base64.NO_WRAP))
      } catch (_: Exception) {
        promise.reject("storage", "Audio file could not be read")
      }
    }
  }

  override fun writeAudio(kind: String, fileId: String, base64: String, promise: Promise) {
    io.execute {
      try {
        val recorded = when (kind) {
          "recording" -> true
          "reference" -> false
          else -> throw IllegalArgumentException("Unsupported audio kind")
        }
        val cap = if (recorded) RECORDING_MAX_BYTES else MAX_BYTES
        val min = if (recorded) 1 else 44
        val targetDir = if (recorded) recordingDirectory else directory
        val targetFile = if (recorded) recordingFile(fileId) else file(fileId)
        require(base64.length <= ((cap + 2) / 3) * 4 + 4)
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        require(bytes.size in min..cap)
        check(targetDir.isDirectory || targetDir.mkdirs())
        val stored = AtomicFile(targetFile)
        val stream = stored.startWrite()
        try {
          stream.write(bytes)
          stored.finishWrite(stream)
        } catch (error: Exception) {
          stored.failWrite(stream)
          throw error
        }
        check(stored.baseFile.length() == bytes.size.toLong())
        promise.resolve(null)
      } catch (_: Exception) {
        promise.reject("storage", "Audio file could not be written")
      }
    }
  }

  override fun exportBackupFile(filename: String, base64: String, promise: Promise) {
    if (!backupFilenamePattern.matches(filename) || pendingExport != null || pendingImport != null) {
      promise.reject("unavailable", "Backup export is unavailable")
      return
    }
    val activity = context.currentActivity
    if (activity == null) {
      promise.reject("unavailable", "Activity is unavailable")
      return
    }
    try {
      val bytes = Base64.decode(base64, Base64.DEFAULT)
      require(bytes.size in 1..BACKUP_MAX_BYTES)
      pendingExport = promise to bytes
      val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "application/zip"
        putExtra(Intent.EXTRA_TITLE, filename)
      }
      activity.startActivityForResult(intent, EXPORT_BACKUP_REQUEST)
    } catch (_: Exception) {
      pendingExport = null
      promise.reject("storage", "Backup archive could not be prepared")
    }
  }

  override fun pickBackupFile(promise: Promise) {
    if (pendingExport != null || pendingImport != null) {
      promise.reject("unavailable", "Backup import is unavailable")
      return
    }
    val activity = context.currentActivity
    if (activity == null) {
      promise.reject("unavailable", "Activity is unavailable")
      return
    }
    try {
      pendingImport = promise
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "application/zip"
        putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/zip", "application/octet-stream"))
      }
      activity.startActivityForResult(intent, PICK_BACKUP_REQUEST)
    } catch (_: Exception) {
      pendingImport = null
      promise.reject("unavailable", "Backup picker could not be opened")
    }
  }

  override fun pickVocabularyFile(promise: Promise) {
    if (pendingExport != null || pendingImport != null) { promise.reject("unavailable", "Picker is busy"); return }
    val activity = context.currentActivity ?: run { promise.reject("unavailable", "Activity is unavailable"); return }
    try {
      pendingImport = promise
      pendingVocabulary = true
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "*/*"
        putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("text/plain", "text/csv", "text/tab-separated-values", "application/json"))
      }
      activity.startActivityForResult(intent, PICK_BACKUP_REQUEST)
    } catch (_: Exception) {
      pendingImport = null
      pendingVocabulary = false
      promise.reject("unavailable", "Picker could not be opened")
    }
  }

  override fun isManagedDictionaryPath(path: String, promise: Promise) {
    promise.resolve(
      dictionaryPathAllowed(context.filesDir, "gstudy-dictionary", path, false) ||
        dictionaryPathAllowed(context.cacheDir, "gstudy-dictionary-basic", path, false)
    )
  }

  // Android exposes an app directory through /data/user/0 and /data/data.
  // Canonicalize only the Context-owned parent; still lstat every leaf, including
  // a missing staging path, so dangling symlinks cannot masquerade as new files.
  private fun dictionaryPathAllowed(parent: File, name: String, path: String, allowMissing: Boolean): Boolean =
    ManagedDictionaryPaths.allows(parent, name, path, allowMissing) { candidate ->
      try { OsConstants.S_ISLNK(Os.lstat(candidate.path).st_mode) }
      catch (error: android.system.ErrnoException) {
        if (error.errno == OsConstants.ENOENT) false
        else throw java.io.IOException("Cannot inspect dictionary path", error)
      }
    }

  private fun dictionaryHttps(url: java.net.URL): Boolean =
    url.protocol == "https" && url.userInfo == null && url.ref == null && (url.port == -1 || url.port == 443)

  private fun modelStorage(promise: Promise, work: () -> Any?) {
    try {
      modelIo.execute {
        try { promise.resolve(work()) }
        catch (_: Exception) { promise.reject("storage", "Offline model storage failed") }
      }
    } catch (_: java.util.concurrent.RejectedExecutionException) {
      promise.reject("unavailable", "Offline model storage is unavailable")
    }
  }

  override fun offlineModelRoot(promise: Promise) =
    modelStorage(promise) { modelFiles.root().path }

  override fun createOfflineModelStage(id: String, promise: Promise) =
    modelStorage(promise) { modelFiles.stage(id) }

  override fun removeOfflineModelDirectory(name: String, promise: Promise) =
    modelStorage(promise) { modelFiles.remove(name); null }

  override fun promoteOfflineModelDirectory(stage: String, generation: String, promise: Promise) =
    modelStorage(promise) { modelFiles.promote(stage, generation); null }

  override fun readOfflineModelGeneration(id: String, promise: Promise) =
    modelStorage(promise) { modelFiles.readActive(id) }

  override fun commitOfflineModelGeneration(id: String, generation: String, promise: Promise) =
    modelStorage(promise) { modelFiles.commit(id, generation); null }

  override fun clearOfflineModelGeneration(id: String, generation: String, promise: Promise) =
    modelStorage(promise) { modelFiles.clear(id, generation); null }

  override fun downloadOfflineModelFile(
    url: String, stage: String, file: String, hosts: ReadableArray,
    maxBytes: Double, wifiOnly: Boolean, promise: Promise,
  ) {
    val allowlist = try {
      check(maxBytes.isFinite() && maxBytes.toLong().toDouble() == maxBytes && hosts.size() in 1..16)
      (0 until hosts.size()).map { requireNotNull(hosts.getString(it)) }.toSet()
    } catch (_: Exception) {
      promise.reject("invalid", "Invalid offline model request")
      return
    }
    try {
      modelFiles.reserveDownload()
    } catch (_: Exception) {
      promise.reject("unavailable", "Offline model download is busy")
      return
    }
    try {
      modelIo.execute {
        try {
          modelFiles.download(url, stage, file, allowlist, maxBytes.toLong(), wifiOnly)
          promise.resolve(null)
        } catch (_: Exception) {
          promise.reject("storage", "Offline model download failed")
        }
      }
    } catch (_: java.util.concurrent.RejectedExecutionException) {
      modelFiles.releaseDownload()
      promise.reject("unavailable", "Offline model download is unavailable")
    }
  }

  override fun downloadVoiceModelFile(url: String, destination: String, maxBytes: Double, promise: Promise) {
    if (!maxBytes.isFinite() || maxBytes.toLong().toDouble() != maxBytes || maxBytes <= 0 || maxBytes > 200 * 1024 * 1024) {
      promise.reject("invalid", "Invalid voice model request"); return
    }
    try { modelFiles.reserveDownload() } catch (_: Exception) {
      promise.reject("unavailable", "Model transfer is busy"); return
    }
    try { modelIo.execute {
      try {
        modelFiles.download(url, "", "", setOf("huggingface.co", "us.aws.cdn.hf.co", "cdn-lfs.huggingface.co", "cdn-lfs-us-1.hf.co", "cdn-lfs-eu-1.hf.co", "cas-bridge.xethub.hf.co", "raw.githubusercontent.com"), maxBytes.toLong(), false, destination)
        promise.resolve(null)
      } catch (error: Exception) {
        val code = if (error is java.io.InterruptedIOException) "timeout" else "downloadFailed"
        promise.reject(code, "Voice model transfer failed")
      }
    } } catch (_: java.util.concurrent.RejectedExecutionException) {
      modelFiles.releaseDownload(); promise.reject("unavailable", "Model transfer is unavailable")
    }
  }

  /** Native link validation is a preflight only; transfer timeouts still cover blocked hosts. */
  override fun getLearningConnectivity(promise: Promise) {
    val caps = connectivity.getNetworkCapabilities(connectivity.activeNetwork)
    promise.resolve(caps?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET) == true &&
      caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED))
  }

  override fun cancelOfflineModelDownload(promise: Promise) {
    modelFiles.cancel()
    promise.resolve(null)
  }

  private fun dictionaryRelease(url: java.net.URL): Boolean = dictionaryHttps(url) &&
    url.host == "github.com" && url.query == null &&
    Regex("/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/releases/download/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+").matches(url.path)

  override fun downloadLearningText(requestId: String, url: String, maxBytes: Double, promise: Promise) =
    learningTransfer(requestId, url, maxBytes, null, 0, promise)

  override fun downloadLearningPack(requestId: String, url: String, byteLength: Double, sha256: String, uncompressedByteLength: Double, promise: Promise) {
    if (!Regex("[a-f0-9]{64}").matches(sha256) || uncompressedByteLength < 1 || uncompressedByteLength > 128 * 1024 * 1024 || uncompressedByteLength.toLong().toDouble() != uncompressedByteLength) {
      promise.reject("invalid", "Invalid pack descriptor"); return
    }
    learningTransfer(requestId, url, byteLength, sha256, uncompressedByteLength.toLong(), promise)
  }

  // One bounded lane, a fixed repository and no redirects. Gzip is streamed to cache, never decoded as text in memory.
  private fun learningTransfer(requestId: String, url: String, maxBytes: Double, expectedHash: String?, outputBytes: Long, promise: Promise) {
    val parsed = try { java.net.URL(url) } catch (_: Exception) { null }
    val cap = maxBytes.toLong()
    val pack = expectedHash != null
    val extension = if (pack) "[A-Za-z0-9_./-]+\\.json\\.gz" else "[A-Za-z0-9_./-]+\\.json"
    if (!Regex("[a-zA-Z0-9_-]{1,100}").matches(requestId) || parsed == null ||
        parsed.protocol != "https" || parsed.host != "raw.githubusercontent.com" || parsed.port != -1 || parsed.userInfo != null || parsed.query != null || parsed.ref != null ||
        !parsed.path.startsWith("/ToiNguyen321/g-study-assets/main/") || !Regex(extension).matches(parsed.path) || parsed.path.split('/').any { it == ".." || it == "." } ||
        cap <= 0 || cap > (if (pack) 32L else 16L) * 1024 * 1024 || cap.toDouble() != maxBytes) {
      promise.reject("invalid", "Invalid learning content request"); return
    }
    synchronized(this) {
      if (learningRequest != null) { promise.reject("busy", "Learning transfer busy"); return }
      learningRequest = requestId; learningCanceled = false; learningBytes = 0
    }
    learningIo.execute {
      var connection: HttpsURLConnection? = null
      var folder: File? = null
      var result: String? = null
      var failureCode = "unavailable"
      try {
        check(!learningCanceled)
        val deadline = SystemClock.elapsedRealtime() + if (pack) 180000 else 15000
        connection = parsed.openConnection() as HttpsURLConnection
        learningConnection = connection
        connection.instanceFollowRedirects = false
        connection.connectTimeout = 15000; connection.readTimeout = 15000
        connection.useCaches = false
        connection.setRequestProperty("Accept-Encoding", "identity")
        connection.connect()
        check(connection.responseCode == 200)
        val encoding = connection.getHeaderField("Content-Encoding")
        check(encoding == null || encoding.equals("identity", true))
        check(connection.contentLengthLong < 0 || connection.contentLengthLong <= cap)
        val memory = if (!pack) ByteArrayOutputStream() else null
        if (pack) {
          folder = File(context.cacheDir, "gstudy-learning-pack-$requestId")
          check(!folder.exists() && folder.mkdir() && folder.canonicalFile.parentFile == context.cacheDir.canonicalFile)
        }
        val compressed = folder?.let { File(it, "pack.gz") }
        val output: java.io.OutputStream = compressed?.outputStream() ?: memory!!
        val digest = MessageDigest.getInstance("SHA-256")
        connection.inputStream.use { input -> output.use { sink ->
          val buffer = ByteArray(16384)
          while (true) {
            check(!learningCanceled && SystemClock.elapsedRealtime() < deadline)
            val count = input.read(buffer)
            if (count < 0) break
            check(count.toLong() <= cap - learningBytes)
            sink.write(buffer, 0, count); digest.update(buffer, 0, count); learningBytes += count
          }
        } }
        check(!learningCanceled && SystemClock.elapsedRealtime() < deadline && learningBytes > 0)
        if (!pack) {
          val decoder = Charsets.UTF_8.newDecoder().onMalformedInput(java.nio.charset.CodingErrorAction.REPORT)
          result = decoder.decode(java.nio.ByteBuffer.wrap(memory!!.toByteArray())).toString()
        } else {
          check(learningBytes == cap && digest.digest().joinToString("") { "%02x".format(it) } == expectedHash)
          val envelope = File(folder!!, "envelope.json")
          var written = 0L
          GZIPInputStream(compressed!!.inputStream()).use { input -> envelope.outputStream().use { sink ->
            val buffer = ByteArray(16384)
            while (true) {
              check(!learningCanceled && SystemClock.elapsedRealtime() < deadline)
              val count = input.read(buffer)
              if (count < 0) break
              check(count.toLong() <= outputBytes - written)
              sink.write(buffer,0,count); written += count
            }
            sink.flush(); sink.fd.sync()
          } }
          check(!learningCanceled && written == outputBytes)
          compressed.delete()
          result = envelope.absolutePath
        }
      } catch (error: Exception) {
        failureCode = when (error) {
          is java.net.UnknownHostException -> "network"
          is java.net.SocketTimeoutException -> "timeout"
          else -> "unavailable"
        }
        folder?.deleteRecursively()
      }
      finally { connection?.disconnect(); learningConnection = null; learningRequest = null }
      if (result != null) promise.resolve(result) else promise.reject(failureCode, "Learning content unavailable")
    }
  }
  override fun learningTransferBytes(requestId: String, promise: Promise) { promise.resolve(if (learningRequest == requestId) learningBytes.toDouble() else 0.0) }
  override fun cancelLearningTransfer(requestId: String, promise: Promise) {
    if (learningRequest == requestId) { learningCanceled = true; learningConnection?.disconnect() }
    promise.resolve(null)
  }
  override fun observeLearningConnectivity(enabled: Boolean, promise: Promise) {
    try {
      learningNetwork?.let { connectivity.unregisterNetworkCallback(it) }; learningNetwork = null
      if (enabled) {
        val callback = object : android.net.ConnectivityManager.NetworkCallback() {
          override fun onAvailable(network: android.net.Network) { emitCurrentConnectivity() }
          override fun onLost(network: android.net.Network) { emitCurrentConnectivity() }
          override fun onCapabilitiesChanged(network: android.net.Network, caps: android.net.NetworkCapabilities) { emitCurrentConnectivity() }
          private fun emitCurrentConnectivity() {
            val caps = connectivity.getNetworkCapabilities(connectivity.activeNetwork)
            val online = caps?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET) == true && caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            emitOnLearningConnectivity(com.facebook.react.bridge.Arguments.createMap().apply { putBoolean("online", online) })
          }
        }
        learningNetwork = callback
        if (Build.VERSION.SDK_INT >= 24) connectivity.registerDefaultNetworkCallback(callback)
      }
      promise.resolve(null)
    } catch (_: Exception) { promise.reject("unavailable", "Network observation unavailable") }
  }

  override fun downloadDictionary(url: String, destination: String, maxBytes: Double, promise: Promise) {
    val cap = maxBytes.toLong()
    val directory = File(context.filesDir, "gstudy-dictionary")
    if (!dictionaryPathAllowed(context.filesDir, "gstudy-dictionary", directory.absolutePath, false)) { promise.reject("invalid", "Invalid dictionary directory"); return }
    val expected = File(directory.canonicalFile, "download-stage.sqlite")
    if (!dictionaryPathAllowed(context.filesDir, "gstudy-dictionary", destination, true)) { promise.reject("invalid", "Invalid dictionary staging file"); return }
    val target = File(destination).canonicalFile
    val parsed = try { java.net.URL(url) } catch (_: Exception) {
      promise.reject("invalid", "Invalid dictionary download"); return
    }
    if (!dictionaryRelease(parsed) || cap <= 0 || cap.toDouble() != maxBytes || cap > 20L * 1024 * 1024 || target != expected || !expected.path.startsWith(context.filesDir.canonicalPath + File.separator)) {
      promise.reject("invalid", "Invalid dictionary download"); return
    }
    synchronized(this) {
      if (dictionaryBusy) { promise.reject("unavailable", "Download is busy"); return }
      dictionaryCanceled = false
      dictionaryBusy = true
    }
    try { dictionaryIo.execute {
      var connection: HttpsURLConnection? = null
      val deadline = SystemClock.elapsedRealtime() + 180000
      var succeeded = false
      try {
        var current = parsed
        var redirects = 0
        while (true) {
          check(!dictionaryCanceled && SystemClock.elapsedRealtime() < deadline)
          // Every new connection starts with no auth/cookie headers. Never auto-follow.
          connection = current.openConnection() as HttpsURLConnection
          dictionaryConnection = connection
          connection.instanceFollowRedirects = false
          connection.connectTimeout = 30000
          connection.readTimeout = 30000
          connection.useCaches = false
          connection.setRequestProperty("Accept-Encoding", "identity")
          connection.connect()
          val code = connection.responseCode
          if (code !in listOf(301, 302, 303, 307, 308)) break
          check(redirects++ < 5)
          val next = java.net.URL(current, connection.getHeaderField("Location") ?: error("Missing redirect"))
          check(dictionaryHttps(next) && (next.host == "release-assets.githubusercontent.com" || (next.host == "github.com" && next.path == parsed.path)))
          connection.disconnect()
          current = next
        }
        check(!dictionaryCanceled && connection.responseCode == 200)
        val encoding = connection.getHeaderField("Content-Encoding")
        check(encoding == null || encoding.equals("identity", true))
        val length = connection.contentLengthLong
        check(length < 0 || length <= cap)
        connection.inputStream.use { input -> target.outputStream().use { output ->
          val buffer = ByteArray(32768)
          var written = 0L
          while (true) {
            check(!dictionaryCanceled && SystemClock.elapsedRealtime() < deadline)
            val count = input.read(buffer)
            if (count < 0) break
            check(count.toLong() <= cap - written)
            output.write(buffer, 0, count)
            written += count
          }
          check(written > 0)
          output.flush()
          output.fd.sync()
        } }
        check(!dictionaryCanceled)
        succeeded = true
      } catch (_: Exception) {
        target.delete()
      } finally {
        connection?.disconnect()
        dictionaryConnection = null
        dictionaryBusy = false
      }
      // JS starts extraction as soon as this promise settles. Release the
      // transfer slot first so that continuation cannot observe a stale busy flag.
      if (succeeded) promise.resolve(null)
      else promise.reject("storage", "Dictionary download failed")
    } } catch (_: java.util.concurrent.RejectedExecutionException) {
      dictionaryBusy = false
      promise.reject("unavailable", "Download is unavailable")
    }
  }

  override fun extractDictionaryGzip(source: String, destination: String, maxBytes: Double, promise: Promise) {
    val cap = maxBytes.toLong()
    val directory = File(context.filesDir, "gstudy-dictionary")
    val input = File(source)
    val output = File(destination)
    try {
      check(dictionaryPathAllowed(context.filesDir, "gstudy-dictionary", directory.absolutePath, false))
      check(dictionaryPathAllowed(context.filesDir, "gstudy-dictionary", source, false))
      check(input.canonicalFile == File(directory, "download-stage.sqlite").canonicalFile && input.isFile && !OsConstants.S_ISLNK(Os.lstat(source).st_mode))
      check(dictionaryPathAllowed(context.filesDir, "gstudy-dictionary", destination, true))
      check(output.canonicalFile == File(directory.canonicalFile, "extract-stage.sqlite") && !output.exists())
      check(cap > 0 && cap.toDouble() == maxBytes && cap <= 50L * 1024 * 1024)
    } catch (_: Exception) { promise.reject("invalid", "Invalid dictionary extraction"); return }
    synchronized(this) {
      if (dictionaryBusy) { promise.reject("unavailable", "Dictionary transfer is busy"); return }
      dictionaryCanceled = false
      dictionaryBusy = true
    }
    try { dictionaryIo.execute {
      var succeeded = false
      try {
        input.inputStream().buffered().use { raw ->
          raw.mark(2)
          check(raw.read() == 0x1f && raw.read() == 0x8b)
          raw.reset()
          GZIPInputStream(raw, 32768).use { gzip -> output.outputStream().use { target ->
            val buffer = ByteArray(32768)
            var written = 0L
            while (true) {
              check(!dictionaryCanceled)
              val count = gzip.read(buffer)
              if (count < 0) break
              check(count.toLong() <= cap - written)
              target.write(buffer, 0, count)
              written += count
            }
            check(written > 0 && !dictionaryCanceled)
            target.flush()
            target.fd.sync()
          } }
        }
        succeeded = true
      } catch (_: Exception) {
        output.delete()
      } finally { dictionaryBusy = false }
      if (succeeded) promise.resolve(null)
      else promise.reject("invalid", "Dictionary gzip extraction failed")
    } } catch (_: java.util.concurrent.RejectedExecutionException) {
      dictionaryBusy = false
      promise.reject("unavailable", "Dictionary extraction unavailable")
    }
  }

  override fun cancelDictionaryDownload(promise: Promise) {
    dictionaryCanceled = true
    dictionaryConnection?.disconnect()
    promise.resolve(null)
  }

  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode == EXPORT_BACKUP_REQUEST) {
      val active = pendingExport ?: return
      pendingExport = null
      val (promise, bytes) = active
      val uri = data?.data
      if (resultCode != Activity.RESULT_OK || uri == null) {
        promise.resolve(false)
        return
      }
      io.execute {
        try {
          context.contentResolver.openOutputStream(uri)?.use { stream ->
            stream.write(bytes)
            stream.flush()
          } ?: throw IllegalStateException("Output stream unavailable")
          promise.resolve(true)
        } catch (_: Exception) {
          promise.reject("storage", "Backup archive could not be saved")
        }
      }
    } else if (requestCode == PICK_BACKUP_REQUEST) {
      val promise = pendingImport ?: return
      pendingImport = null
      val vocabulary = pendingVocabulary
      pendingVocabulary = false
      val uri = data?.data
      if (resultCode != Activity.RESULT_OK || uri == null) {
        promise.resolve(null)
        return
      }
      io.execute {
        try {
          if (vocabulary) {
            val filename = context.contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
              if (cursor.moveToFirst()) cursor.getString(0) else null
            } ?: throw IllegalArgumentException("Missing file name")
            require(filename.substringAfterLast('.', "").lowercase() in setOf("txt", "csv", "tsv", "json"))
          }
          val bytes = context.contentResolver.openInputStream(uri)?.use { input ->
            val output = ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            while (true) {
              val count = input.read(buffer)
              if (count < 0) break
              val limit = if (vocabulary) 2 * 1024 * 1024 else BACKUP_MAX_BYTES
              check(count <= limit - output.size())
              output.write(buffer, 0, count)
            }
            output.toByteArray()
          } ?: throw IllegalStateException("Input stream unavailable")
          if (vocabulary) {
            val decoder = Charsets.UTF_8.newDecoder().onMalformedInput(java.nio.charset.CodingErrorAction.REPORT).onUnmappableCharacter(java.nio.charset.CodingErrorAction.REPORT)
            promise.resolve(decoder.decode(java.nio.ByteBuffer.wrap(bytes)).toString())
          } else promise.resolve(Base64.encodeToString(bytes, Base64.NO_WRAP))
        } catch (_: Exception) {
          promise.reject("storage", "Backup archive could not be read")
        }
      }
    }
  }

  override fun onNewIntent(intent: Intent) = Unit

  override fun onHostResume() { playback.post { foreground = true } }
  override fun onHostPause() { playback.post { foreground = false; cancelCapture(); releasePlayer() } }
  override fun onHostDestroy() { onHostPause() }

  override fun invalidate() {
    learningCanceled = true
    learningConnection?.disconnect()
    learningIo.shutdown()
    learningNetwork?.let { connectivity.unregisterNetworkCallback(it) }
    learningNetwork = null
    modelFiles.cancel()
    modelIo.shutdown()
    context.removeLifecycleEventListener(this)
    context.removeActivityEventListener(this)
    playback.post { cancelCapture(); releasePlayer(); thread.quitSafely() }
    io.shutdown()
    dictionaryCanceled = true
    dictionaryConnection?.disconnect()
    dictionaryIo.shutdown()
    super.invalidate()
  }
}
