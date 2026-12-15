package io.github.bradmeintjes.treader

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLDecoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.Future

/**
 * Direct http(s) book downloads into the app cache. Emits "progress", "done" and "error";
 * the web layer imports finished files into the library and then calls remove().
 */
@CapacitorPlugin(name = "Downloads")
class DownloadsPlugin : Plugin(), TorrentEngine.Listener {
    private val pool = Executors.newFixedThreadPool(2)
    private val running = ConcurrentHashMap<String, Future<*>>()

    private fun dir(id: String) = File(context.cacheDir, "downloads/$id")

    override fun load() {
        TorrentEngine.listener = this
    }

    // Torrent events share the same names and shapes as direct downloads.
    private var lastNotify = 0L
    override fun onProgress(id: String, title: String, received: Long, total: Long, books: Int) {
        emit(
            "progress",
            JSObject().put("id", id).put("received", received).put("total", total).put("title", title).put("books", books),
        )
        val now = System.currentTimeMillis()
        if (now - lastNotify > 1000) {
            lastNotify = now
            TorrentService.update(context)
        }
    }

    private fun JSObject.book(file: BookFile) = put("path", file.path).put("name", file.name).put("source", file.source)

    override fun onFile(id: String, file: BookFile) {
        emit("file", JSObject().put("id", id).book(file))
    }

    override fun onDone(id: String, files: List<BookFile>) {
        val list = com.getcapacitor.JSArray()
        for (file in files) list.put(JSObject().book(file))
        emit("done", JSObject().put("id", id).put("files", list))
    }

    override fun onError(id: String, message: String) {
        emit("error", JSObject().put("id", id).put("message", message))
    }

    override fun onIdle() {
        context.stopService(android.content.Intent(context, TorrentService::class.java))
        context.getSystemService(android.app.NotificationManager::class.java)
            .cancel(TorrentService.NOTIFICATION_ID)
    }

    @PluginMethod
    fun start(call: PluginCall) {
        val id = call.getString("id") ?: return call.reject("id required")
        val url = call.getString("url") ?: return call.reject("url required")
        if (url.startsWith("magnet:", ignoreCase = true)) {
            val title = call.getString("title") ?: "Downloading"
            askForNotifications()
            val skip = call.getArray("skip")?.toList<String>()?.toSet() ?: emptySet()
            TorrentEngine.start(context, id, url, title, call.getBoolean("keepSharing", false) == true, skip)
            TorrentService.ensureRunning(context)
        } else {
            running[id]?.cancel(true)
            running[id] = pool.submit { run(id, url) }
        }
        call.resolve()
    }

    @PluginMethod
    fun cancel(call: PluginCall) {
        val id = call.getString("id") ?: return call.reject("id required")
        running.remove(id)?.cancel(true)
        TorrentEngine.cancel(id)
        dir(id).deleteRecursively()
        call.resolve()
    }

    @PluginMethod
    fun setKeepSharing(call: PluginCall) {
        if (call.getBoolean("on", false) != true) TorrentEngine.stopSeeding()
        call.resolve()
    }

    /** Delete a finished download's file once the library has imported it. */
    @PluginMethod
    fun remove(call: PluginCall) {
        val id = call.getString("id") ?: return call.reject("id required")
        dir(id).deleteRecursively()
        call.resolve()
    }

    /** The torrent progress notification needs this on Android 13+; ask once, the first time. */
    private fun askForNotifications() {
        val permission = android.Manifest.permission.POST_NOTIFICATIONS
        val act = activity ?: return
        if (androidx.core.content.ContextCompat.checkSelfPermission(context, permission) ==
            android.content.pm.PackageManager.PERMISSION_GRANTED
        ) return
        val prefs = context.getSharedPreferences("treader", android.content.Context.MODE_PRIVATE)
        if (prefs.getBoolean("askedNotifications", false)) return
        prefs.edit().putBoolean("askedNotifications", true).apply()
        act.runOnUiThread { androidx.core.app.ActivityCompat.requestPermissions(act, arrayOf(permission), 41) }
    }

    private fun emit(event: String, data: JSObject) = notifyListeners(event, data, true)

    private fun run(id: String, start: String) {
        val out = dir(id)
        try {
            out.deleteRecursively()
            out.mkdirs()
            var url = URL(start)
            var conn: HttpURLConnection
            var hops = 0
            while (true) {
                conn = url.openConnection() as HttpURLConnection
                conn.instanceFollowRedirects = false
                conn.connectTimeout = 20_000
                conn.readTimeout = 30_000
                conn.setRequestProperty("User-Agent", "TReader")
                val code = conn.responseCode
                if (code in 300..399 && hops < 8) {
                    val loc = conn.getHeaderField("Location") ?: break
                    url = URL(url, loc)
                    conn.disconnect()
                    hops++
                    continue
                }
                if (code !in 200..299) throw DownloadError("Server error $code")
                break
            }
            val name = DownloadNames.fileName(
                conn.getHeaderField("Content-Disposition"), url.path, conn.contentType,
            ) ?: throw DownloadError("No valid book file")
            val total = conn.contentLengthLong
            val file = File(out, name)
            var received = 0L
            var last = 0L
            conn.inputStream.use { input ->
                file.outputStream().use { output ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        if (Thread.currentThread().isInterrupted) throw InterruptedException()
                        val n = input.read(buf)
                        if (n < 0) break
                        output.write(buf, 0, n)
                        received += n
                        val now = System.currentTimeMillis()
                        if (now - last > 250) {
                            last = now
                            emit("progress", JSObject().put("id", id).put("received", received).put("total", total))
                        }
                    }
                }
            }
            running.remove(id)
            emit("done", JSObject().put("id", id).put("path", file.absolutePath).put("name", name))
        } catch (e: InterruptedException) {
            out.deleteRecursively()
        } catch (e: DownloadError) {
            running.remove(id)
            out.deleteRecursively()
            emit("error", JSObject().put("id", id).put("message", e.message))
        } catch (e: Exception) {
            running.remove(id)
            out.deleteRecursively()
            emit("error", JSObject().put("id", id).put("message", "Download failed"))
        }
    }
}

class DownloadError(message: String) : Exception(message)

object DownloadNames {
    /**
     * A safe file name for a downloaded book, from Content-Disposition, the URL path or the
     * MIME type, or null when nothing says it is a supported book format.
     */
    fun fileName(disposition: String?, path: String?, mime: String?): String? {
        val fromHeader = disposition?.let { headerName(it) }
        val fromPath = path?.substringAfterLast('/')?.let { decode(it) }?.takeIf { it.isNotBlank() }
        for (candidate in listOfNotNull(fromHeader, fromPath)) {
            if (BookFormats.fromName(candidate) != null) return sanitize(candidate)
        }
        val ext = BookFormats.fromMime(mime) ?: return null
        val base = (fromHeader ?: fromPath)?.substringBeforeLast('.')?.takeIf { it.isNotBlank() } ?: "book"
        return sanitize("$base.$ext")
    }

    private fun headerName(h: String): String? {
        Regex("filename\\*=(?:UTF-8''|utf-8'')?([^;]+)", RegexOption.IGNORE_CASE).find(h)?.let {
            return decode(it.groupValues[1].trim().trim('"'))
        }
        return Regex("filename=\"?([^\";]+)\"?", RegexOption.IGNORE_CASE).find(h)?.groupValues?.get(1)?.trim()
    }

    private fun decode(s: String) = try { URLDecoder.decode(s, "UTF-8") } catch (e: Exception) { s }

    fun sanitize(name: String): String =
        name.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001f]"), "_").trim().take(150).ifBlank { "book" }
}
