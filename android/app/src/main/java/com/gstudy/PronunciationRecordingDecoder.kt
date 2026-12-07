package com.gstudy

import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.os.SystemClock
import android.system.Os
import android.system.OsConstants
import java.io.File
import java.io.FileInputStream
import java.nio.ByteOrder
import java.security.MessageDigest
import kotlin.math.abs
import kotlin.math.roundToLong

internal data class PronunciationPcm(val samples: FloatArray, val sampleRate: Int, val durationMs: Long)

/** Native-only AAC/M4A decoder. Verifies the submitted file before decoding,
 * retains one open descriptor, and never sends PCM/base64 through React Native.
 * Mono/stereo PCM16/float output is accepted; downmixing does not alter loudness
 * beyond the arithmetic channel average. The C++ worker owns anti-alias resampling.
 */
internal object PronunciationRecordingDecoder {
  fun decode(root: File, id: String, expectedBytes: Long, checksum: String, durationMs: Long): PronunciationPcm {
    require(Regex("[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}").matches(id))
    require(expectedBytes in 1L..(2L * 1024 * 1024) && durationMs in 1L..30000L)
    require(Regex("[a-f0-9]{64}").matches(checksum))
    require(root.canonicalFile == root.absoluteFile && root.isDirectory)
    val file = File(root, "$id.m4a")
    require(file.canonicalFile == file.absoluteFile)
    val entry = Os.lstat(file.path)
    require((entry.st_mode and OsConstants.S_IFMT) == OsConstants.S_IFREG && entry.st_size == expectedBytes)
    FileInputStream(file).use { input ->
      val opened = Os.fstat(input.fd)
      require(opened.st_ino == entry.st_ino && opened.st_dev == entry.st_dev)
      val digest = MessageDigest.getInstance("SHA-256")
      val bytes = ByteArray(32768)
      var count = 0L
      while (true) {
        val read = input.read(bytes)
        if (read < 0) break
        count += read
        require(count <= expectedBytes)
        digest.update(bytes, 0, read)
      }
      require(count == expectedBytes && digest.digest().joinToString("") { "%02x".format(it) } == checksum)
      input.channel.position(0)
      val extractor = MediaExtractor()
      var codec: MediaCodec? = null
      try {
        extractor.setDataSource(input.fd)
        require(extractor.trackCount == 1)
        val format = extractor.getTrackFormat(0)
        require(format.getString(MediaFormat.KEY_MIME) == "audio/mp4a-latm")
        var rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        require(rate in 8000..48000 && channels in 1..2)
        if (format.containsKey(MediaFormat.KEY_DURATION)) require(format.getLong(MediaFormat.KEY_DURATION) in 1L..30000000L)
        extractor.selectTrack(0)
        val decoder = MediaCodec.createDecoderByType("audio/mp4a-latm")
        codec = decoder
        decoder.configure(format, null, null, 0)
        decoder.start()
        var encoding = AudioFormat.ENCODING_PCM_16BIT
        var incomingEnded = false
        var outgoingEnded = false
        var outputSamples = FloatArray(rate * 30)
        var size = 0
        val info = MediaCodec.BufferInfo()
        val deadline = SystemClock.elapsedRealtime() + 30000L
        while (!outgoingEnded) {
          require(SystemClock.elapsedRealtime() < deadline)
          if (!incomingEnded) {
            val index = decoder.dequeueInputBuffer(10000)
            if (index >= 0) {
              val buffer = requireNotNull(decoder.getInputBuffer(index))
              buffer.clear()
              val read = extractor.readSampleData(buffer, 0)
              if (read < 0) {
                decoder.queueInputBuffer(index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                incomingEnded = true
              } else {
                require(extractor.sampleTime >= 0 && extractor.sampleTime <= 30250000L)
                decoder.queueInputBuffer(index, 0, read, extractor.sampleTime, 0)
                extractor.advance()
              }
            }
          }
          val index = decoder.dequeueOutputBuffer(info, 10000)
          if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
            require(size == 0)
            val decoded = decoder.outputFormat
            rate = decoded.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            channels = decoded.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            encoding = if (decoded.containsKey(MediaFormat.KEY_PCM_ENCODING)) decoded.getInteger(MediaFormat.KEY_PCM_ENCODING) else AudioFormat.ENCODING_PCM_16BIT
            require(rate in 8000..48000 && channels in 1..2)
            require(encoding == AudioFormat.ENCODING_PCM_16BIT || encoding == AudioFormat.ENCODING_PCM_FLOAT)
            outputSamples = FloatArray(rate * 30)
          } else if (index >= 0) {
            try {
              val buffer = requireNotNull(decoder.getOutputBuffer(index)).order(ByteOrder.nativeOrder())
              val sampleBytes = if (encoding == AudioFormat.ENCODING_PCM_FLOAT) 4 else 2
              require(info.offset >= 0 && info.size >= 0 && info.offset + info.size <= buffer.capacity() && info.size % (sampleBytes * channels) == 0)
              buffer.position(info.offset)
              buffer.limit(info.offset + info.size)
              val frames = info.size / (sampleBytes * channels)
              require(size + frames <= outputSamples.size)
              repeat(frames) {
                var mixed = 0.0
                repeat(channels) {
                  val value = if (encoding == AudioFormat.ENCODING_PCM_FLOAT) buffer.float else buffer.short / 32768.0f
                  require(value.isFinite() && value >= -1f && value <= 1f)
                  mixed += value
                }
                outputSamples[size++] = (mixed / channels).toFloat()
              }
              outgoingEnded = (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0
            } finally { decoder.releaseOutputBuffer(index, false) }
          }
        }
        val actualDuration = (size * 1000.0 / rate).roundToLong()
        val after = Os.fstat(input.fd)
        val current = Os.lstat(file.path)
        require(size > 0 && abs(actualDuration - durationMs) <= 250L)
        require(after.st_ino == opened.st_ino && after.st_size == opened.st_size && current.st_ino == opened.st_ino && current.st_dev == opened.st_dev)
        return PronunciationPcm(outputSamples.copyOf(size), rate, actualDuration)
      } finally {
        runCatching { codec?.stop() }
        codec?.release()
        extractor.release()
      }
    }
  }
}
