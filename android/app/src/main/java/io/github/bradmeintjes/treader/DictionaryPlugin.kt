package io.github.bradmeintjes.treader

import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.io.InputStream
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.zip.GZIPInputStream

/**
 * The offline dictionary: WordNet 3.1 (Princeton, permissive licence), downloaded once from
 * the npm registry and kept in app storage. Lookups read the index and data files directly
 * (binary search, then seek), so nothing is loaded into memory. The word forms and the
 * wording of the card are worked out in TypeScript (src/lib/dictionary).
 */
@CapacitorPlugin(name = "Dictionary")
class DictionaryPlugin : Plugin() {
    private val io = Executors.newSingleThreadExecutor()
    private val dir get() = File(context.filesDir, "dictionary")

    private fun background(call: PluginCall, work: () -> Unit) = io.execute {
        try {
            work()
        } catch (e: Exception) {
            call.reject(e.message ?: "Dictionary error")
        }
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val ready = WordNet.complete(dir)
        call.resolve(JSObject().put("installed", ready).put("bytes", if (ready) WordNet.size(dir) else 0))
    }

    @PluginMethod
    fun install(call: PluginCall) = background(call) {
        val tmp = File(context.cacheDir, "dictionary-download")
        tmp.deleteRecursively()
        tmp.mkdirs()
        val conn = URL(WordNet.URL).openConnection() as HttpURLConnection
        conn.connectTimeout = 20_000
        conn.readTimeout = 30_000
        try {
            if (conn.responseCode !in 200..299) throw Exception("Download failed (${conn.responseCode}).")
            val total = conn.contentLengthLong.takeIf { it > 0 } ?: WordNet.SIZE
            val sha = MessageDigest.getInstance("SHA-1")
            var read = 0L
            var lastSent = -1
            val counting = object : InputStream() {
                val src = conn.inputStream
                override fun read(): Int {
                    val b = src.read()
                    if (b >= 0) count(byteArrayOf(b.toByte()), 0, 1)
                    return b
                }
                override fun read(b: ByteArray, off: Int, len: Int): Int {
                    val n = src.read(b, off, len)
                    if (n > 0) count(b, off, n)
                    return n
                }
                private fun count(b: ByteArray, off: Int, n: Int) {
                    sha.update(b, off, n)
                    read += n
                    val pct = (read * 100 / total).toInt().coerceIn(0, 100)
                    if (pct != lastSent) {
                        lastSent = pct
                        notifyListeners("progress", JSObject().put("fraction", pct / 100.0))
                    }
                }
                override fun close() = src.close()
            }
            val gz = GZIPInputStream(counting, 64 * 1024)
            try {
                Tar.extract(gz, tmp, WordNet::wanted)
                // Read to the very end so the checksum covers the whole file.
                val rest = ByteArray(8192)
                while (gz.read(rest, 0, rest.size) >= 0) Unit
                while (counting.read(rest, 0, rest.size) >= 0) Unit
            } finally {
                gz.close()
            }
            val hex = sha.digest().joinToString("") { "%02x".format(it) }
            if (hex != WordNet.SHA1) throw Exception("The dictionary download was damaged. Try again.")
            if (!WordNet.complete(tmp)) throw Exception("The dictionary download was incomplete. Try again.")
            dir.deleteRecursively()
            if (!tmp.renameTo(dir)) {
                tmp.copyRecursively(dir, overwrite = true)
                tmp.deleteRecursively()
            }
            call.resolve(JSObject().put("installed", true).put("bytes", WordNet.size(dir)))
        } finally {
            conn.disconnect()
            tmp.deleteRecursively()
        }
    }

    @PluginMethod
    fun remove(call: PluginCall) = background(call) {
        dir.deleteRecursively()
        call.resolve()
    }

    /** The index line for a lemma ("fixed"), or null. pos: noun, verb, adj, adv. */
    @PluginMethod
    fun indexLine(call: PluginCall) = background(call) {
        val pos = WordNet.pos(call.getString("pos"))
        val lemma = call.getString("lemma") ?: return@background call.reject("lemma required")
        val line = RandomAccessFile(File(dir, "index.$pos"), "r").use { WordNet.search(it, lemma) }
        call.resolve(JSObject().put("line", line ?: ""))
    }

    /** The synset lines at these byte offsets of data.<pos>. */
    @PluginMethod
    fun dataLines(call: PluginCall) = background(call) {
        val pos = WordNet.pos(call.getString("pos"))
        val offsets = call.getArray("offsets")?.toList<Any>()?.map { (it as Number).toLong() } ?: emptyList()
        val lines = RandomAccessFile(File(dir, "data.$pos"), "r").use { f -> offsets.map { WordNet.lineAt(f, it) } }
        call.resolve(JSObject().put("lines", JSArray().apply { lines.forEach { put(it) } }))
    }
}
