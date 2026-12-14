package io.github.bradmeintjes.treader

import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.util.UUID

/**
 * Books and links sent to TReader: "Open with", Share, and magnet links. Files are copied
 * into the cache so the web layer can read them; links are passed through.
 */
@CapacitorPlugin(name = "Incoming")
class IncomingPlugin : Plugin() {
    private val pending = mutableListOf<JSObject>()

    @PluginMethod
    fun takePending(call: PluginCall) {
        val items = synchronized(pending) { pending.toList().also { pending.clear() } }
        call.resolve(JSObject().put("items", JSArray(items)))
    }

    @PluginMethod
    fun remove(call: PluginCall) {
        val path = call.getString("path") ?: return call.reject("path required")
        val file = File(path)
        if (file.canonicalPath.startsWith(File(context.cacheDir, "incoming").canonicalPath)) file.delete()
        call.resolve()
    }

    fun handle(intent: Intent?) {
        intent ?: return
        val uris = mutableListOf<Uri>()
        var text: String? = null
        when (intent.action) {
            Intent.ACTION_VIEW -> intent.data?.let { uri ->
                when (uri.scheme?.lowercase()) {
                    "magnet", "http", "https" -> text = uri.toString()
                    "content", "file" -> uris += uri
                }
            }
            Intent.ACTION_SEND -> {
                @Suppress("DEPRECATION")
                (intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))?.let { uris += it }
                text = intent.getStringExtra(Intent.EXTRA_TEXT)
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                @Suppress("DEPRECATION")
                intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris += it }
            }
            else -> return
        }
        val link = if (uris.isEmpty()) text?.let { IncomingText.extractLink(it) } else null
        if (link != null) deliver(JSObject().put("kind", "link").put("url", link))
        if (uris.isNotEmpty()) Thread { for (uri in uris) copy(uri) }.start()
    }

    private fun copy(uri: Uri) {
        try {
            val name = DownloadNames.sanitize(displayName(uri) ?: uri.lastPathSegment ?: "book")
            val dir = File(context.cacheDir, "incoming/${UUID.randomUUID()}").apply { mkdirs() }
            val file = File(dir, name)
            context.contentResolver.openInputStream(uri)?.use { input ->
                file.outputStream().use { input.copyTo(it) }
            } ?: return
            deliver(JSObject().put("kind", "file").put("path", file.absolutePath).put("name", name))
        } catch (e: Exception) {
            deliver(JSObject().put("kind", "error").put("message", "Couldn't open the shared file"))
        }
    }

    private fun displayName(uri: Uri): String? = try {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
            if (it.moveToFirst()) it.getString(0) else null
        }
    } catch (e: Exception) {
        null
    }

    private fun deliver(item: JSObject) {
        synchronized(pending) { pending += item }
        notifyListeners("incoming", JSObject(), true)
    }
}

object IncomingText {
    private val magnet = Regex("magnet:\\?[^\\s\"'<>]+", RegexOption.IGNORE_CASE)
    private val http = Regex("https?://[^\\s\"'<>]+", RegexOption.IGNORE_CASE)

    /** The first magnet link in shared text, else the first http(s) link. */
    fun extractLink(text: String): String? =
        magnet.find(text)?.value ?: http.find(text)?.value?.trimEnd('.', ',', ')', ']')
}
