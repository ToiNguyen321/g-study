package com.gstudy

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.system.Os
import android.util.AtomicFile
import java.io.File
import java.io.FileNotFoundException
import java.net.Proxy
import java.net.InetAddress
import java.util.UUID
import java.util.concurrent.CancellationException
import java.util.concurrent.TimeUnit
import okhttp3.Call
import okhttp3.CookieJar
import okhttp3.Dns
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request

/** Private storage and streaming transport. A single transfer owns its destination until it settles. */
internal class GStudyOfflineModelFiles(private val context: Context) {
  private val token = Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,127}")
  private val generationToken = Regex("[a-f0-9]{32}")
  private val client = OkHttpClient.Builder()
    .followRedirects(false)
    .followSslRedirects(false)
    .retryOnConnectionFailure(false)
    .cookieJar(CookieJar.NO_COOKIES)
    .proxy(Proxy.NO_PROXY)
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(30, TimeUnit.SECONDS)
    .build()
  private val lock = Any()
  private var running = false
  private var canceled = false
  private var activeCall: Call? = null

  fun root(): File {
    val directory = File(context.noBackupFilesDir.canonicalFile, "offline-models")
    check(directory.canonicalFile == directory)
    check(directory.isDirectory || directory.mkdir())
    return directory
  }

  private fun child(name: String): File = File(root(), name).also {
    check(it.canonicalFile == it)
  }

  private fun generation(name: String, prefix: String): String {
    require(name.startsWith(prefix) && generationToken.matches(name.takeLast(32)))
    val id = name.drop(prefix.length).dropLast(33)
    require(token.matches(id) && name == "${prefix}${id}_${name.takeLast(32)}")
    return id
  }

  private fun activeRecord(id: String): AtomicFile {
    require(token.matches(id))
    return AtomicFile(child("active_$id"))
  }

  fun stage(id: String): String {
    require(token.matches(id))
    val name = "stage_${id}_${UUID.randomUUID().toString().replace("-", "")}"
    check(child(name).mkdir())
    return name
  }

  fun remove(name: String) {
    val prefix = if (name.startsWith("stage_")) "stage_" else "model_"
    val id = generation(name, prefix)
    if (prefix == "model_") check(readActive(id) != name)
    val directory = child(name)
    if (!directory.exists()) return
    check(directory.isDirectory)
    // Model packs contain only direct files. Never descend into unexpected directories.
    val entries = directory.listFiles() ?: error("Invalid model directory")
    entries.forEach { check(it.delete()) }
    check(directory.delete())
  }

  fun promote(stage: String, target: String) {
    require(generation(stage, "stage_") == generation(target, "model_"))
    require(stage.takeLast(32) == target.takeLast(32))
    val source = child(stage)
    val destination = child(target)
    check(source.isDirectory && !destination.exists())
    Os.rename(source.path, destination.path)
  }

  fun readActive(id: String): String? {
    val file = activeRecord(id)
    try {
      return file.openRead().use { stream ->
        val buffer = ByteArray(170)
        var count = 0
        while (count < buffer.size) {
          val read = stream.read(buffer, count, buffer.size - count)
          if (read < 0) break
          count += read
        }
        check(count in 1 until buffer.size)
        buffer.decodeToString(0, count).also { require(generation(it, "model_") == id) }
      }
    } catch (error: FileNotFoundException) {
      if (file.baseFile.exists()) throw error
      return null
    }
  }

  fun commit(id: String, target: String) {
    require(generation(target, "model_") == id && child(target).isDirectory)
    val file = activeRecord(id)
    val stream = file.startWrite()
    try {
      stream.write(target.encodeToByteArray())
      stream.fd.sync()
      file.finishWrite(stream)
    } catch (error: Exception) {
      file.failWrite(stream)
      throw error
    }
    check(readActive(id) == target)
  }

  fun clear(id: String, target: String) {
    require(generation(target, "model_") == id && readActive(id) == target)
    activeRecord(id).delete()
    check(readActive(id) == null)
  }

  private fun allow(url: HttpUrl, hosts: Set<String>) {
    require(
      url.isHttps && url.port == 443 && url.host in hosts &&
        url.encodedUsername.isEmpty() && url.encodedPassword.isEmpty() && url.fragment == null,
    )
  }

  fun cancel() = synchronized(lock) {
    canceled = true
    activeCall?.cancel()
  }

  fun reserveDownload() = synchronized(lock) {
    check(!running)
    canceled = false
    running = true
  }

  fun releaseDownload() = synchronized(lock) {
    activeCall = null
    running = false
  }

  fun download(url: String, stage: String, file: String, hosts: Set<String>, maxBytes: Long, wifiOnly: Boolean, voiceDestination: String? = null) {
    var ownedTarget: File? = null
    try {
      require(maxBytes in 1..(2L * 1024 * 1024 * 1024))
      val target = if (voiceDestination == null) {
        require(token.matches(file))
        generation(stage, "stage_")
        File(child(stage), file)
      } else {
        // Voice downloads can write only the SDK's four known files in private staging.
        // Installed/previous models and arbitrary sandbox paths are never writable here.
        val root = File(context.filesDir.absoluteFile, "KittenTTS")
        val candidate = File(voiceDestination)
        val relative = candidate.relativeTo(root).invariantSeparatorsPath
        require(Regex("(NanoInt8|Nano|Micro|Mini)-staging/(kitten-tts-(nano|micro|mini)-0[.]8(-int8)?/(kitten_tts_(nano|micro|mini)_v0_8[.]onnx|voices[.]npz)|CEPhonemizer/(en_rules|en_list))").matches(relative))
        val expected = File(root.canonicalFile, relative)
        check(candidate.canonicalFile == expected)
        expected
      }
      check(target.parentFile?.isDirectory == true && target == target.canonicalFile)
      var current = url.toHttpUrl()
      allow(current, hosts)
      require(current.query == null)
      val transport = if (wifiOnly) {
        val manager = context.getSystemService(ConnectivityManager::class.java) ?: error("Wi-Fi unavailable")
        val network = manager.activeNetwork ?: error("Wi-Fi unavailable")
        check(manager.getNetworkCapabilities(network)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true)
        client.newBuilder().socketFactory(network.socketFactory)
          .dns(object : Dns {
            override fun lookup(hostname: String): List<InetAddress> = network.getAllByName(hostname).asList()
          }).build()
      } else client
      val boundedTransport = if (voiceDestination == null) transport else
        transport.newBuilder().readTimeout(15, TimeUnit.SECONDS).build()
      val timeoutNanos = TimeUnit.SECONDS.toNanos(if (voiceDestination == null) 30 + maxBytes / (128 * 1024) else 300)
      val started = System.nanoTime()
      repeat(6) { hop ->
        val remaining = timeoutNanos - (System.nanoTime() - started)
        check(remaining > 0)
        val request = Request.Builder().url(current).header("Accept-Encoding", "identity").build()
        val call = boundedTransport.newCall(request)
        call.timeout().timeout(remaining, TimeUnit.NANOSECONDS)
        synchronized(lock) {
          if (canceled) throw CancellationException()
          activeCall = call
        }
        call.execute().use { response ->
          if (response.code in setOf(301, 302, 303, 307, 308)) {
            check(hop < 5)
            current = current.resolve(response.header("Location") ?: error("Missing redirect")) ?: error("Invalid redirect")
            allow(current, hosts)
          } else {
            check(response.code == 200)
            check(response.header("Content-Encoding")?.equals("identity", true) != false)
            val body = response.body ?: error("Missing model body")
            check(body.contentLength() in -1L..maxBytes)
            check(target.createNewFile())
            ownedTarget = target
            body.byteStream().use { input ->
              target.outputStream().use { output ->
                val buffer = ByteArray(32 * 1024)
                var total = 0L
                while (true) {
                  val count = input.read(buffer)
                  if (count < 0) break
                  check(count <= maxBytes - total)
                  output.write(buffer, 0, count)
                  total += count
                }
                check(if (voiceDestination == null) total == maxBytes else total > 0)
                output.fd.sync()
              }
            }
            synchronized(lock) { if (canceled) throw CancellationException() }
            return
          }
        }
      }
      error("Model redirect limit reached")
    } catch (error: Exception) {
      ownedTarget?.delete()
      throw error
    } finally {
      releaseDownload()
    }
  }
}
