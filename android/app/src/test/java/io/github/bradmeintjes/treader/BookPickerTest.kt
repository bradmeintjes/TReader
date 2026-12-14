package io.github.bradmeintjes.treader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BookPickerTest {
    private fun c(path: String, size: Long = 1000) = BookPicker.Candidate(path, size)

    @Test
    fun picksTheOnlyBook() {
        assertEquals(1, BookPicker.choose(listOf(c("Emma/cover.jpg"), c("Emma/Emma.epub"), c("Emma/info.nfo"))))
    }

    @Test
    fun prefersEpubOverOtherFormats() {
        assertEquals(2, BookPicker.choose(listOf(c("Emma.pdf"), c("Emma.mobi"), c("Emma.EPUB"))))
    }

    @Test
    fun largerFileWinsWithinAFormat() {
        assertEquals(1, BookPicker.choose(listOf(c("sample.epub", 50), c("Emma.epub", 900_000))))
    }

    @Test
    fun noBookMeansNull() {
        assertNull(BookPicker.choose(listOf(c("movie.mkv"), c("readme.txt"))))
        assertNull(BookPicker.choose(listOf(c("empty.epub", 0))))
        assertNull(BookPicker.choose(emptyList()))
    }
}
