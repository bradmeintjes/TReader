package io.github.bradmeintjes.treader

import android.content.Intent
import android.os.Bundle
import android.os.SystemClock
import android.view.ActionMode
import android.view.KeyEvent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // The splash stays until the library has drawn (or 3 s), so there's no blank flash.
        val shownAt = SystemClock.uptimeMillis()
        installSplashScreen().setKeepOnScreenCondition {
            !SplashGate.ready && SystemClock.uptimeMillis() - shownAt < 3000
        }
        registerPlugin(ReaderControlsPlugin::class.java)
        registerPlugin(DownloadsPlugin::class.java)
        registerPlugin(IncomingPlugin::class.java)
        registerPlugin(BookStorePlugin::class.java)
        registerPlugin(DictionaryPlugin::class.java)
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null) incoming()?.handle(intent)
    }

    override fun onDestroy() {
        // "Keep sharing" lasts while the app is open; closing it stops seeding.
        if (isFinishing) TorrentEngine.stopSeeding()
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        incoming()?.handle(intent)
    }

    private fun incoming() = bridge?.getPlugin("Incoming")?.instance as? IncomingPlugin

    override fun onActionModeStarted(mode: ActionMode) {
        super.onActionModeStarted(mode)
        // In the reader, selected text gets TReader's own toolbar instead of Copy/Share.
        if (TextMenu.hidden) mode.menu.clear()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val controls = bridge?.getPlugin("ReaderControls")?.instance as? ReaderControlsPlugin
        if (controls?.handleKey(event) == true) return true
        return super.dispatchKeyEvent(event)
    }
}

/** Set once the web app has drawn its first screen. */
object SplashGate {
    @Volatile var ready = false
}
