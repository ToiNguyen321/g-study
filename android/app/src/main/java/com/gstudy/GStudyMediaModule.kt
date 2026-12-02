package com.gstudy

import android.Manifest
import android.content.Context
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
import android.util.AtomicFile
import android.util.Base64
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import java.io.File
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.Executors
import org.json.JSONObject

class GStudyMediaModule(private val context: ReactApplicationContext) :
  NativeGStudyMediaSpec(context), LifecycleEventListener {
  private val directory = File(context.noBackupFilesDir, "reference-audio")
  private val recordingDirectory = File(context.noBackupFilesDir, "recordings")
  private val io = Executors.newSingleThreadExecutor()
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
  private var foreground = true

  private data class Capture(
    val session: String, val id: String, val temporary: File,
    val startedAt: Long, var recorder: MediaRecorder?,
  )
  private var capture: Capture? = null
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
  }

  private companion object {
    const val MAX_BYTES = 3 * 1024 * 1024
    const val RECORDING_MAX_BYTES = 2 * 1024 * 1024
    const val RECORDING_LIMIT = 60_000
    val filePattern = Regex("[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}")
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
            require(value == 0.75 || value == 1.0 || value == 1.25)
            if (current.isPlaying) current.playbackParams = current.playbackParams.setSpeed(value.toFloat())
            speed = value.toFloat()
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

  private fun snapshot(current: MediaPlayer): String =
    JSONObject().put("durationMs", current.duration)
      .put("positionMs", if (ended) current.duration else pendingSeek ?: current.currentPosition)
      .put("playing", current.isPlaying).put("speed", speed.toDouble())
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

  override fun onHostResume() { playback.post { foreground = true } }
  override fun onHostPause() { playback.post { foreground = false; cancelCapture(); releasePlayer() } }
  override fun onHostDestroy() { onHostPause() }

  override fun invalidate() {
    context.removeLifecycleEventListener(this)
    playback.post { cancelCapture(); releasePlayer(); thread.quitSafely() }
    io.shutdown()
    super.invalidate()
  }
}
