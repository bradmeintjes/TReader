package io.github.bradmeintjes.treader

import org.junit.Assert.assertEquals
import org.junit.Test

class BookPickerTest {
    private fun c(path: String, size: Long = 1000) = BookPicker.Candidate(path, size)

    @Test
    fun takesEveryBookAndSkipsEverythingElse() {
        val files = listOf(
            c("Austen/cover.jpg"), c("Austen/Emma.epub"), c("Austen/info.nfo"),
            c("Austen/Persuasion.mobi"), c("Austen/Extras/Letters.PDF"), c("Austen/audio.mp3"),
        )
        assertEquals(listOf(1, 3, 4), BookPicker.chooseAll(files))
    }

    @Test
    fun oneBookTorrentStillWorks() {
        assertEquals(listOf(0), BookPicker.chooseAll(listOf(c("Emma.epub"))))
    }

    @Test
    fun noBooksMeansNothing() {
        assertEquals(emptyList<Int>(), BookPicker.chooseAll(listOf(c("movie.mkv"), c("readme.txt"))))
        assertEquals(emptyList<Int>(), BookPicker.chooseAll(listOf(c("empty.epub", 0))))
        assertEquals(emptyList<Int>(), BookPicker.chooseAll(emptyList()))
    }

    @Test
    fun sameNameInTwoFoldersGetsANumber() {
        assertEquals(
            listOf("Emma.epub", "Emma (2).epub", "emma (3).EPUB", "Notes"),
            BookPicker.uniqueNames(listOf("Emma.epub", "Emma.epub", "emma.EPUB", "Notes")),
        )
    }
}
