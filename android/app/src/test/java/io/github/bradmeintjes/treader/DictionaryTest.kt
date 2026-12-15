package io.github.bradmeintjes.treader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.RandomAccessFile
import java.nio.file.Files

class DictionaryTest {
    private fun indexFile(lines: List<String>): RandomAccessFile {
        val f = File.createTempFile("index", ".noun")
        f.deleteOnExit()
        f.writeText(
            "  1 This software and database is being provided to you\n" +
                "  2 Princeton University under the following license.\n" +
                lines.joinToString("\n") + "\n",
        )
        return RandomAccessFile(f, "r")
    }

    @Test
    fun findsEveryLemmaAndNothingElse() {
        val words = listOf("a", "aardvark", "fix", "fixed", "fixed_star", "truth", "wife", "zymurgy")
        indexFile(words.map { "$it n 1 0 1 0 00001740" }).use { f ->
            for (w in words) assertEquals(w, WordNet.search(f, w)?.substringBefore(' '))
            for (w in listOf("", "aa", "fixe", "fixedd", "truths", "zzz", "0")) assertNull(w, WordNet.search(f, w))
        }
    }

    @Test
    fun searchesALargeFile() {
        val words = (0 until 5000).map { "w%05d".format(it) }
        indexFile(words.map { "$it n 3 1 @ 3 0 00001740 00002137 00002452  " }).use { f ->
            for (w in words.filterIndexed { i, _ -> i % 97 == 0 } + words.last() + words.first()) {
                assertEquals(w, WordNet.search(f, w)?.substringBefore(' '))
            }
            assertNull(WordNet.search(f, "w99999"))
        }
    }

    @Test
    fun readsALineAtAnOffset() {
        val f = File.createTempFile("data", ".noun")
        f.deleteOnExit()
        f.writeText("first line\n00000011 05 n | the second\n")
        RandomAccessFile(f, "r").use { assertEquals("00000011 05 n | the second", WordNet.lineAt(it, 11)) }
    }

    private fun tarEntry(out: ByteArrayOutputStream, path: String, body: ByteArray, type: Char = '0') {
        val h = ByteArray(512)
        path.toByteArray().copyInto(h, 0)
        "%011o".format(body.size).toByteArray().copyInto(h, 124)
        h[156] = type.code.toByte()
        "ustar".toByteArray().copyInto(h, 257)
        out.write(h)
        out.write(body)
        out.write(ByteArray(((512 - body.size % 512) % 512)))
    }

    @Test
    fun extractsOnlyTheDictionaryFiles() {
        val tar = ByteArrayOutputStream()
        tarEntry(tar, "package/package.json", "{}".toByteArray())
        tarEntry(tar, "package/dict/", ByteArray(0), '5')
        tarEntry(tar, "package/dict/index.noun", "fix n 1 0 1 0 00000001\n".toByteArray())
        tarEntry(tar, "package/dict/index.sense", ByteArray(700) { 'x'.code.toByte() })
        tarEntry(tar, "package/dict/data.noun", ByteArray(1300) { 'y'.code.toByte() })
        tar.write(ByteArray(1024))
        val dir = Files.createTempDirectory("dict").toFile()
        Tar.extract(ByteArrayInputStream(tar.toByteArray()), dir, WordNet::wanted)
        assertEquals(setOf("index.noun", "data.noun"), dir.list()!!.toSet())
        assertEquals(1300, File(dir, "data.noun").length())
        assertFalse(WordNet.complete(dir))
        for (name in WordNet.FILES) File(dir, name).writeText("x")
        assertTrue(WordNet.complete(dir))
        dir.deleteRecursively()
    }
}
