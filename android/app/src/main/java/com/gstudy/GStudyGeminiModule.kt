package com.gstudy

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.security.KeyStore
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import okhttp3.Call
import okhttp3.Callback
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import org.json.JSONObject

class GStudyGeminiModule(context: ReactApplicationContext) : NativeGStudyGeminiSpec(context) {
  private val vault = AtomicFile(File(context.noBackupFilesDir, "gemini-credential"))
  private val client = OkHttpClient.Builder()
    .followRedirects(false)
    .followSslRedirects(false)
    .retryOnConnectionFailure(false)
    .callTimeout(20, TimeUnit.SECONDS)
    .build()
  private val calls = ConcurrentHashMap<String, Call>()

  private companion object {
    const val KEY_ALIAS = "gstudy.gemini.v1"
    const val IV_BYTES = 12
    const val MAX_BYTES = 64 * 1024
    const val SPEECH_MODEL = "gemini-3.8-flash-lite-tts"
    const val MAX_SPEECH_RESPONSE = 4 * 1024 * 1024 + MAX_BYTES
    val keyPattern = Regex("[A-Za-z0-9._-]{16,512}")
    val modelPattern = Regex("[a-zA-Z0-9._-]{1,100}")
    val jsonType = "application/json; charset=utf-8".toMediaType()
  }

  private fun encryptionKey(create: Boolean): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (store.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
    check(create)
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
      init(
        KeyGenParameterSpec.Builder(
          KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .build(),
      )
      generateKey()
    }
  }

  @Synchronized
  private fun credential(): JSONObject? {
    val data = try {
      vault.readFully()
    } catch (missing: FileNotFoundException) {
      if (vault.baseFile.exists()) throw missing
      return null
    }
    check(data.size in (IV_BYTES + 16)..2048)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(
      Cipher.DECRYPT_MODE, encryptionKey(false),
      GCMParameterSpec(128, data.copyOfRange(0, IV_BYTES)),
    )
    return JSONObject(cipher.doFinal(data, IV_BYTES, data.size - IV_BYTES).decodeToString())
  }

  override fun configurationId(promise: Promise) {
    try {
      promise.resolve(credential()?.getString("id"))
    } catch (_: Exception) {
      promise.reject("storage", "Credential storage unavailable")
    }
  }

  @Synchronized
  override fun saveKey(key: String, promise: Promise) {
    if (!keyPattern.matches(key)) {
      promise.reject("invalidInput", "Invalid credential format")
      return
    }
    try {
      val id = UUID.randomUUID().toString()
      val record = JSONObject().put("id", id).put("key", key).toString().encodeToByteArray()
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.ENCRYPT_MODE, encryptionKey(true))
      check(cipher.iv.size == IV_BYTES)
      val encrypted = cipher.iv + cipher.doFinal(record)
      val stream = vault.startWrite()
      try {
        stream.write(encrypted)
        vault.finishWrite(stream)
      } catch (error: Exception) {
        vault.failWrite(stream)
        throw error
      }
      check(vault.readFully().contentEquals(encrypted))
      promise.resolve(id)
    } catch (_: Exception) {
      promise.reject("storage", "Credential storage unavailable")
    }
  }

  @Synchronized
  override fun removeKey(promise: Promise) {
    try {
      // Delete the encryption key as well as the encrypted file.
      KeyStore.getInstance("AndroidKeyStore").apply {
        load(null)
        if (containsAlias(KEY_ALIAS)) deleteEntry(KEY_ALIAS)
      }
      vault.delete()
      check(!vault.baseFile.exists())
      promise.resolve(null)
    } catch (_: Exception) {
      promise.reject("storage", "Credential storage unavailable")
    }
  }

  override fun digest(input: String, promise: Promise) {
    val bytes = MessageDigest.getInstance("SHA-256").digest(input.encodeToByteArray())
    promise.resolve(bytes.joinToString("") { "%02x".format(it) })
  }

  override fun request(
    requestId: String, model: String, body: String, configurationId: String,
    candidateKey: String, promise: Promise,
  ) {
    val speaking = candidateKey.isEmpty() && body.contains("\"inlineData\"")
    val requestLimit = if (speaking) 3 * 1024 * 1024 + MAX_BYTES else MAX_BYTES
    if (!modelPattern.matches(model) || body.encodeToByteArray().size > requestLimit) {
      promise.reject("invalidInput", "Invalid Gemini request")
      return
    }
    val key = try {
      if (candidateKey.isNotEmpty()) candidateKey
      else credential()?.takeIf { it.getString("id") == configurationId }?.getString("key")
    } catch (_: Exception) {
      promise.reject("storage", "Credential storage unavailable")
      return
    }
    if (key == null || !keyPattern.matches(key)) {
      promise.reject("notConfigured", "Gemini is not configured")
      return
    }
    val request = Request.Builder()
      .url("https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent")
      .header("x-goog-api-key", key)
      .post(body.toRequestBody(jsonType))
      .build()
    val speech = model == SPEECH_MODEL && candidateKey.isEmpty()
    val responseLimit = if (speech) MAX_SPEECH_RESPONSE else MAX_BYTES
    val call = client.newCall(request)
    if (speech || speaking) call.timeout().timeout(45, TimeUnit.SECONDS)
    if (calls.putIfAbsent(requestId, call) != null) {
      promise.reject("invalidInput", "Duplicate Gemini request")
      return
    }
    call.enqueue(object : Callback {
      override fun onFailure(call: Call, error: IOException) {
        calls.remove(requestId, call)
        val code = when {
          call.isCanceled() -> "cancelled"
          error is SocketTimeoutException || error is java.io.InterruptedIOException -> "timeout"
          error is UnknownHostException -> "offline"
          else -> "unavailable"
        }
        promise.reject(code, "Gemini request failed")
      }

      override fun onResponse(call: Call, response: Response) {
        try {
          response.use {
            val raw = if (response.isSuccessful) {
              readResponse(response, responseLimit)
            } else {
              readResponse(response, MAX_BYTES) ?: ""
            }
            when {
              call.isCanceled() -> promise.reject("cancelled", "Gemini request cancelled")
              raw == null -> promise.reject("payloadTooLarge", "Gemini response too large")
              else -> promise.resolve(JSONObject().put("status", response.code).put("body", raw).toString())
            }
          }
        } catch (_: IOException) {
          promise.reject(if (call.isCanceled()) "cancelled" else "unavailable", "Gemini request failed")
        } finally {
          calls.remove(requestId, call)
        }
      }
    })
  }

  private fun readResponse(response: Response, limit: Int): String? {
    val body = response.body ?: return ""
    if (body.contentLength() > limit) return null
    val output = ByteArrayOutputStream()
    val chunk = ByteArray(4096)
    val input = body.byteStream()
    while (true) {
      val count = input.read(chunk)
      if (count < 0) break
      if (count > limit - output.size()) return null
      output.write(chunk, 0, count)
    }
    return output.toByteArray().decodeToString()
  }

  override fun cancel(requestId: String) {
    calls[requestId]?.cancel()
  }

  override fun invalidate() {
    calls.values.forEach { it.cancel() }
    super.invalidate()
  }
}
