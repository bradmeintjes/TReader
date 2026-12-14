package io.github.bradmeintjes.treader

import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ReaderControlsTest {
    @Test
    fun volumeKeysMapToPageTurns() {
        assertEquals("next", VolumeKeys.direction(KeyEvent.KEYCODE_VOLUME_DOWN))
        assertEquals("prev", VolumeKeys.direction(KeyEvent.KEYCODE_VOLUME_UP))
        assertNull(VolumeKeys.direction(KeyEvent.KEYCODE_ENTER))
    }

    @Test
    fun brightnessIsClampedOrFollowsSystem() {
        assertEquals(-1f, Brightness.windowValue(-1.0))
        assertEquals(-1f, Brightness.windowValue(Double.NaN))
        assertEquals(0.01f, Brightness.windowValue(0.0))
        assertEquals(0.5f, Brightness.windowValue(0.5))
        assertEquals(1f, Brightness.windowValue(3.0))
    }
}
