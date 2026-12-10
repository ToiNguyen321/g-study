package com.gstudy

import android.app.DownloadManager
import android.content.Context
import org.json.JSONObject

/** Observes OS-owned transfer metadata, never SDK files or private preferences.
 * ML Kit Translation is currently the app's only DownloadManager client. Bind
 * only a single new row after its explicit request; ambiguity stays unknown.
 * Any future DownloadManager client must provide explicit request-ID binding.
 */
internal class TranslationDownloadProgress(context: Context) {
  private val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
  private var before = emptySet<Long>()
  private var id: Long? = null
  private data class Row(val id: Long, val status: Int, val reason: Int, val done: Long, val total: Long)

  private fun rows(): List<Row> = try {
    val result = mutableListOf<Row>()
    manager.query(DownloadManager.Query())?.use { cursor ->
      fun column(name: String) = cursor.getColumnIndexOrThrow(name)
      val ids = column(DownloadManager.COLUMN_ID)
      val status = column(DownloadManager.COLUMN_STATUS)
      val reason = column(DownloadManager.COLUMN_REASON)
      val done = column(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)
      val total = column(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)
      while (cursor.moveToNext() && result.size < 256) {
        result.add(Row(cursor.getLong(ids), cursor.getInt(status), cursor.getInt(reason), cursor.getLong(done), cursor.getLong(total)))
      }
    }
    result
  } catch (_: Exception) { emptyList() }

  fun begin() { before = rows().map { it.id }.toSet(); id = null }

  fun appendTo(json: JSONObject) {
    val rows = rows()
    if (id == null) {
      val candidates = rows.filter { it.id !in before }
      if (candidates.size == 1) id = candidates[0].id
    }
    val row = rows.singleOrNull { it.id == id }
    val state = when {
      row == null -> "preparing"
      row.status == DownloadManager.STATUS_PAUSED && row.reason == DownloadManager.PAUSED_QUEUED_FOR_WIFI -> "waitingForWifi"
      row.status == DownloadManager.STATUS_PAUSED -> "waitingForNetwork"
      row.status == DownloadManager.STATUS_SUCCESSFUL -> "installing"
      else -> "downloading"
    }
    json.put("downloadState", state)
    if (row != null && row.total > 0 && row.done >= 0 && row.done <= row.total) {
      json.put("downloadProgress", JSONObject().put("completed", row.done).put("total", row.total).put("unit", "bytes"))
    }
  }
}
