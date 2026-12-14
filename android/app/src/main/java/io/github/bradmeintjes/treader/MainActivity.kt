package io.github.bradmeintjes.treader

import android.content.Intent
import android.os.Bundle
import android.view.KeyEvent
import androidx.activity.enableEdgeToEdge
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(ReaderControlsPlugin::class.java)
        registerPlugin(DownloadsPlugin::class.java)
        registerPlugin(IncomingPlugin::class.java)
        registerPlugin(BookStorePlugin::class.java)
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

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val controls = bridge?.getPlugin("ReaderControls")?.instance as? ReaderControlsPlugin
        if (controls?.handleKey(event) == true) return true
        return super.dispatchKeyEvent(event)
    }
}
