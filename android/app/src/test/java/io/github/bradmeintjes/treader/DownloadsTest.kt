package io.github.bradmeintjes.treader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DownloadsTest {
    @Test
    fun nameFromPath() {
        assertEquals("Emma.epub", DownloadNames.fileName(null, "/books/Emma.epub", "application/octet-stream"))
        assertEquals("My Book.pdf", DownloadNames.fileName(null, "/x/My%20Book.pdf", null))
    }

    @Test
    fun nameFromContentDisposition() {
        assertEquals("War and Peace.epub", DownloadNames.fileName("attachment; filename=\"War and Peace.epub\"", "/dl?id=3", null))
        assertEquals("Çà.fb2", DownloadNames.fileName("attachment; filename*=UTF-8''%C3%87%C3%A0.fb2", "/dl", null))
    }

    @Test
    fun extensionFromMime() {
        assertEquals("download.epub", DownloadNames.fileName(null, "/download", "application/epub+zip"))
        assertEquals("book.pdf", DownloadNames.fileName(null, "/", "application/pdf"))
    }

    @Test
    fun notABook() {
        assertNull(DownloadNames.fileName(null, "/page.html", "text/html"))
    }

    @Test
    fun sanitizes() {
        assertEquals("a_b_c.epub", DownloadNames.sanitize("a/b:c.epub"))
    }

    @Test
    fun extractsLinksFromSharedText() {
        assertEquals(
            "magnet:?xt=urn:btih:abc&dn=Emma",
            IncomingText.extractLink("Check this magnet:?xt=urn:btih:abc&dn=Emma please"),
        )
        assertEquals("https://x.org/a.epub", IncomingText.extractLink("Book: https://x.org/a.epub."))
        assertNull(IncomingText.extractLink("no links here"))
    }
}
