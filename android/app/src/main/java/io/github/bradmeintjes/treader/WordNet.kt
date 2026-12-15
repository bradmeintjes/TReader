package io.github.bradmeintjes.treader

import java.io.File
import java.io.InputStream
import java.io.RandomAccessFile

/** WordNet file access, kept free of Android classes so it is unit-testable. */
object WordNet {
    const val URL = "https://registry.npmjs.org/wordnet-db/-/wordnet-db-3.1.14.tgz"
    const val SHA1 = "7ba1ec2cb5730393f0856efcc738a60085426199"
    const val SIZE = 10_548_693L
    val FILES = listOf("noun", "verb", "adj", "adv").flatMap { listOf("index.$it", "data.$it") }

    fun pos(p: String?): String = when (p) {
        "noun", "verb", "adj", "adv" -> p
        else -> throw IllegalArgumentException("pos must be noun, verb, adj or adv")
    }

    /** Tar entries to keep: package/dict/index.noun -> index.noun. */
    fun wanted(path: String): String? = path.substringAfterLast('/').takeIf { path.contains("dict/") && it in FILES }

    fun complete(dir: File) = FILES.all { File(dir, it).length() > 0 }

    fun size(dir: File) = FILES.sumOf { File(dir, it).length() }

    /** The line at this byte offset (a data file's synset offsets point at line starts). */
    fun lineAt(f: RandomAccessFile, offset: Long): String {
        f.seek(offset)
        return readLine(f) ?: ""
    }

    /**
     * Binary search of a sorted WordNet index file for the line whose first field is `key`.
     * The licence header lines start with spaces, which sort before every lemma. `lo` is
     * always the start of a line; lines starting in [lo, hi) are still candidates.
     */
    fun search(f: RandomAccessFile, key: String): String? {
        if (key.isEmpty() || key.contains(' ')) return null
        var lo = 0L
        var hi = f.length()
        while (lo < hi) {
            val mid = (lo + hi) / 2
            // Move to the first line that starts at or after mid.
            if (mid > 0) {
                f.seek(mid - 1)
                readLine(f)
            } else {
                f.seek(0)
            }
            val start = f.filePointer
            if (start >= hi) {
                hi = mid
                continue
            }
            val line = readLine(f) ?: return null
            val cmp = if (line.startsWith(" ")) -1 else line.substringBefore(' ').compareTo(key)
            when {
                cmp == 0 -> return line
                cmp < 0 -> lo = f.filePointer
                else -> hi = mid
            }
        }
        return null
    }

    private fun readLine(f: RandomAccessFile): String? {
        val out = java.io.ByteArrayOutputStream(256)
        while (true) {
            val b = f.read()
            if (b < 0) return if (out.size() == 0) null else out.toString("UTF-8")
            if (b == '\n'.code) return out.toString("UTF-8")
            out.write(b)
        }
    }
}

/** Just enough of tar (ustar, as npm packs) to pull out a few regular files. */
object Tar {
    fun extract(input: InputStream, into: File, keep: (String) -> String?) {
        val header = ByteArray(512)
        while (true) {
            if (!readFully(input, header)) return
            if (header.all { it == 0.toByte() }) return
            val name = field(header, 0, 100)
            val prefix = field(header, 345, 155)
            val path = if (prefix.isNotEmpty()) "$prefix/$name" else name
            val size = field(header, 124, 12).trim().ifEmpty { "0" }.toLong(8)
            val type = header[156].toInt().toChar()
            val target = if (type == '0' || type == '\u0000') keep(path) else null
            val out = target?.let { File(into, it).outputStream().buffered() }
            var left = size
            val buf = ByteArray(64 * 1024)
            while (left > 0) {
                val n = input.read(buf, 0, minOf(buf.size.toLong(), left).toInt())
                if (n < 0) throw Exception("The dictionary download was cut short. Try again.")
                out?.write(buf, 0, n)
                left -= n
            }
            out?.close()
            val pad = (512 - size % 512) % 512
            if (pad > 0) skipFully(input, pad)
        }
    }

    private fun field(h: ByteArray, off: Int, len: Int): String {
        var end = off
        while (end < off + len && h[end] != 0.toByte()) end++
        return String(h, off, end - off, Charsets.UTF_8)
    }

    private fun readFully(input: InputStream, b: ByteArray): Boolean {
        var got = 0
        while (got < b.size) {
            val n = input.read(b, got, b.size - got)
            if (n < 0) return false
            got += n
        }
        return true
    }

    private fun skipFully(input: InputStream, n: Long) {
        var left = n
        val buf = ByteArray(512)
        while (left > 0) {
            val r = input.read(buf, 0, minOf(512L, left).toInt())
            if (r < 0) return
            left -= r
        }
    }
}
