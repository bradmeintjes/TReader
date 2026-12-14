package io.github.bradmeintjes.treader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FolderNamesTest {
    @Test
    fun showsThePathInsideTheVolume() {
        assertEquals("Documents/TReader", FolderNames.display("primary:Documents/TReader"))
        assertEquals("Books", FolderNames.display("1234-ABCD:Books"))
        assertEquals("Device storage", FolderNames.display("primary:"))
    }

    @Test
    fun onlyPlainFileNamesAreSafe() {
        assertTrue(FolderNames.safe("ab12.epub"))
        assertFalse(FolderNames.safe("../secrets"))
        assertFalse(FolderNames.safe("books/x.epub"))
        assertFalse(FolderNames.safe(".."))
        assertFalse(FolderNames.safe(""))
    }
}
