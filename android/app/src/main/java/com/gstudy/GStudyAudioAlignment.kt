package com.gstudy

import android.content.Context
import android.os.Build
import com.k2fsa.sherpa.onnx.ForcedAligner
import com.k2fsa.sherpa.onnx.ForcedAlignerConfig
import com.k2fsa.sherpa.onnx.WaveReader
import java.io.File
import java.security.MessageDigest
import java.util.Locale
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

/** Local, optional analysis. Call only on the module's serial alignment executor. */
internal class GStudyAudioAlignment(private val context: Context) {
  private val cache = File(context.cacheDir, "gstudy-alignment-v1")
  private val model = File(context.noBackupFilesDir, "gstudy-alignment-model-v1")
  private var modelReady = false
  private fun unavailable(reason: String): String {
    if (BuildConfig.DEBUG) android.util.Log.d("GStudyAlignment", "Optional analysis unavailable: $reason")
    return "[]"
  }
  private val wordPattern = Regex("[a-z0-9]+(?:'[a-z0-9]+)*")
  private fun words(text: String) = wordPattern.findAll(text.lowercase(Locale.ROOT).replace('’', '\'')).map { it.value }.toList()
  private fun hash(bytes: ByteArray) = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
  private fun hashFile(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input -> val buffer = ByteArray(65536); while (true) { val count = input.read(buffer); if (count < 0) break; digest.update(buffer, 0, count) } }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun prepareModel() {
    if (modelReady) return
    model.mkdirs()
    val files = JSONObject(context.assets.open("gstudy-alignment/manifest.json").bufferedReader().use { it.readText() }).getJSONObject("files")
    for (name in files.keys()) {
      require(Regex("[a-zA-Z0-9_.-]+").matches(name))
      val expected = files.getJSONObject(name)
      val destination = File(model, name)
      if (!destination.isFile || destination.length() != expected.getLong("bytes") || hashFile(destination) != expected.getString("sha256")) {
        val temporary = File(model, "$name.part")
        context.assets.open("gstudy-alignment/$name").use { input -> temporary.outputStream().use { input.copyTo(it) } }
        require(temporary.length() == expected.getLong("bytes") && hashFile(temporary) == expected.getString("sha256"))
        require(temporary.renameTo(destination))
      }
    }
    modelReady = true
  }

  fun align(file: File, checksum: String, json: String, foreground: () -> Boolean): String {
    // The upstream x86 build alone uses an external ORT; keep this ABI on the safe fallback.
    if (Build.SUPPORTED_ABIS.firstOrNull() == "x86") return unavailable("abi")
    if (json.length > 12000 || checksum.length != 64 || !file.isFile || file.length() !in 1L..(3 * 1024 * 1024).toLong()) return unavailable("input")
    if (hashFile(file) != checksum) return unavailable("checksum")
    val sentences = JSONArray(json)
    if (sentences.length() !in 2..32) return unavailable("sentences")
    val ids = mutableSetOf<String>()
    val text = (0 until sentences.length()).map { index ->
      val sentence = sentences.getJSONObject(index)
      require(sentence.getString("id").isNotEmpty() && ids.add(sentence.getString("id")))
      sentence.getString("text")
    }.joinToString("\n")
    if (text.length > 2048) return "[]"
    val expected = words(text)
    if (expected.isEmpty() || expected.size > 512) return "[]"
    cache.mkdirs()
    val saved = File(cache, hash("sherpa203-mfa300-v2|$checksum|$json".toByteArray()) + ".json")
    if (saved.isFile && saved.length() in 1..64000) {
      val old = saved.readText()
      if (runCatching { JSONArray(old).length() == expected.size }.getOrDefault(false)) return old
    }
    if (!foreground()) return "[]"
    prepareModel()
    val needed = expected.toSet()
    val found = mutableSetOf<String>()
    val subset = StringBuilder()
    File(model, "lexicon.txt").forEachLine { line ->
      if (line.contains(" || ")) {
        val phrase = words(line.substringBefore(" || "))
        if (phrase.isNotEmpty() && (0..(expected.size - phrase.size)).any { expected.subList(it, it + phrase.size) == phrase }) subset.append(line).append('\n')
      } else {
        val key = line.substringBefore(' ')
        if (key in needed) { found.add(key); subset.append(line).append('\n') }
      }
    }
    val unknown = needed - found
    if (unknown.isNotEmpty()) {
      val names = Regex("\\b[A-Z][A-Za-z']{1,63}\\b").findAll(text).map { it.value.lowercase(Locale.ROOT) }.toSet()
      if (unknown.size > 3 || expected.count { it in unknown } * 10 > expected.size || !names.containsAll(unknown)) return unavailable("oov")
      // The model's declared generic unknown-speech phone, not an invented pronunciation.
      unknown.forEach { subset.append(it).append(" spn\n") }
    }
    if (!foreground()) return "[]"
    val lexicon = File(cache, "${UUID.randomUUID()}.lexicon")
    lexicon.writeText(subset.toString())
    try {
      val wave = WaveReader.readWave(file.absolutePath)
      if (wave.sampleRate != 24000 || wave.samples.isEmpty()) return "[]"
      val aligner = ForcedAligner(config = ForcedAlignerConfig(modelDir = model.absolutePath, lexicon = lexicon.absolutePath))
      try {
        if (!foreground()) return "[]"
        val stream = aligner.createStream()
        try {
          stream.acceptWaveform(wave.samples, wave.sampleRate)
          val result = aligner.compute(stream, text)
          if (!foreground()) return "[]"
          val aligned = result.tiers.firstOrNull { it.name == "words" }?.intervals?.filter { it.text.isNotEmpty() } ?: return "[]"
          if (aligned.size != expected.size) return "[]"
          val duration = wave.samples.size * 1000.0 / wave.sampleRate
          var previousEnd = 0
          val output = JSONArray()
          for ((index, word) in aligned.withIndex()) {
            if (!word.start.isFinite() || !word.end.isFinite()) return "[]"
            val start = (word.start * 1000).roundToInt(); val end = (word.end * 1000).roundToInt()
            if (word.text != expected[index] || start < previousEnd || end <= start || end > duration + 30) return "[]"
            output.put(JSONObject().put("text", word.text).put("startMs", start).put("endMs", end)); previousEnd = end
          }
          val encoded = output.toString()
          val staged = File(cache, "${saved.name}.part"); staged.writeText(encoded); staged.renameTo(saved)
          val oldFiles = cache.listFiles()?.filter { it.extension == "json" }?.sortedBy { it.lastModified() } ?: emptyList()
          if (oldFiles.size > 512) oldFiles.take(oldFiles.size - 500).forEach { it.delete() }
          return encoded
        } finally { stream.release() }
      } finally { aligner.release() } // Never retain the large native model between requests.
    } finally { lexicon.delete() }
  }
}
