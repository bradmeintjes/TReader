package io.github.bradmeintjes.treader

import android.view.KeyEvent
import android.view.WindowManager
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Reader-only device controls: screen brightness for this window, keeping the screen on,
 * and turning pages with the volume keys (MainActivity forwards key events here).
 */
@CapacitorPlugin(name = "ReaderControls")
class ReaderControlsPlugin : Plugin() {
    @Volatile
    var volumeKeysEnabled = false
        private set

    /** The app has drawn its first screen: let the splash screen go. */
    @PluginMethod
    fun appReady(call: PluginCall) {
        SplashGate.ready = true
        call.resolve()
    }

    /** brightness: 0..1 for this window, or a negative number to follow the system. */
    @PluginMethod
    fun setBrightness(call: PluginCall) {
        val value = Brightness.windowValue(call.getDouble("brightness") ?: -1.0)
        activity.runOnUiThread {
            val window = activity.window
            val attrs = window.attributes
            attrs.screenBrightness = value
            window.attributes = attrs
            call.resolve()
        }
    }

    @PluginMethod
    fun setKeepAwake(call: PluginCall) {
        val on = call.getBoolean("on") ?: false
        activity.runOnUiThread {
            if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            call.resolve()
        }
    }

    @PluginMethod
    fun setVolumeKeys(call: PluginCall) {
        volumeKeysEnabled = call.getBoolean("enabled") ?: false
        call.resolve()
    }

    /** The reader shows its own highlight toolbar, so it hides Android's Copy/Share menu. */
    @PluginMethod
    fun setTextMenu(call: PluginCall) {
        TextMenu.hidden = !(call.getBoolean("enabled") ?: true)
        call.resolve()
    }

    /** Returns true when the key was used for a page turn and must not change the volume. */
    fun handleKey(event: KeyEvent): Boolean {
        if (!volumeKeysEnabled) return false
        val direction = VolumeKeys.direction(event.keyCode) ?: return false
        if (event.action == KeyEvent.ACTION_DOWN) {
            notifyListeners("volumeKey", JSObject().put("direction", direction))
        }
        return true
    }
}

/** Whether Android's text selection menu is hidden (MainActivity empties it). */
object TextMenu {
    @Volatile var hidden = false
}

/** Pure helpers, kept apart from Android classes so they are unit-testable. */
object Brightness {
    /** Map a requested brightness to WindowManager's screenBrightness (-1 = system). */
    fun windowValue(requested: Double): Float =
        if (requested < 0 || requested.isNaN()) WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        else requested.coerceIn(0.01, 1.0).toFloat()
}

object VolumeKeys {
    fun direction(keyCode: Int): String? = when (keyCode) {
        KeyEvent.KEYCODE_VOLUME_DOWN -> "next"
        KeyEvent.KEYCODE_VOLUME_UP -> "prev"
        else -> null
    }
}
