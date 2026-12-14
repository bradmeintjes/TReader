package io.github.bradmeintjes.treader

import android.os.Bundle
import android.view.KeyEvent
import androidx.activity.enableEdgeToEdge
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(ReaderControlsPlugin::class.java)
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val controls = bridge?.getPlugin("ReaderControls")?.instance as? ReaderControlsPlugin
        if (controls?.handleKey(event) == true) return true
        return super.dispatchKeyEvent(event)
    }
}
