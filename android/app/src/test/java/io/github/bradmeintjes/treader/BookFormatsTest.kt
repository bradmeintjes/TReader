package io.github.bradmeintjes.treader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BookFormatsTest {
    @Test
    fun recognisesExtensionsIgnoringCaseAndQuery() {
        assertEquals("epub", BookFormats.fromName("Pride.EPUB"))
        assertEquals("pdf", BookFormats.fromName("https://x.org/a/b.pdf?token=1#p2"))
        assertEquals("azw3", BookFormats.fromName("book.azw3"))
    }

    @Test
    fun rejectsOtherFiles() {
        assertNull(BookFormats.fromName("song.mp3"))
        assertNull(BookFormats.fromName("README"))
        assertNull(BookFormats.fromName("archive.epub.zip"))
    }

    @Test
    fun recognisesMimeTypes() {
        assertEquals("epub", BookFormats.fromMime("application/epub+zip"))
        assertEquals("pdf", BookFormats.fromMime("Application/PDF; charset=binary"))
        assertNull(BookFormats.fromMime("text/plain"))
        assertNull(BookFormats.fromMime(null))
    }
}
