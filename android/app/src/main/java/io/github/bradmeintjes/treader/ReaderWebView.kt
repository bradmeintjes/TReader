package io.github.bradmeintjes.treader

import android.content.Context
import android.util.AttributeSet
import android.view.ActionMode
import android.view.Menu
import android.view.MenuInflater
import android.view.View
import android.widget.PopupMenu
import com.getcapacitor.CapacitorWebView

/**
 * Capacitor's WebView, except that while the reader shows its own highlight toolbar
 * (TextMenu.hidden), selecting text starts a silent action mode: the selection and its
 * handles work as usual, but Android's floating Copy/Share/Select all bar never appears.
 * Used through res/layout/capacitor_bridge_layout_main.xml, which replaces Capacitor's.
 *
 * Emptying the system menu once it had started wasn't enough: the WebView fills it again
 * each time the selection changes.
 */
class ReaderWebView(context: Context, attrs: AttributeSet?) : CapacitorWebView(context, attrs) {
    override fun startActionMode(callback: ActionMode.Callback, type: Int): ActionMode? {
        if (TextMenu.hidden && type == ActionMode.TYPE_FLOATING) {
            return SilentActionMode(this, callback).takeIf { it.start() }
        }
        return super.startActionMode(callback, type)
    }
}

/** An action mode with a menu that is never shown. */
class SilentActionMode(view: View, private val callback: ActionMode.Callback) : ActionMode() {
    private val popup = PopupMenu(view.context, view)
    private var titleText: CharSequence? = null
    private var subtitleText: CharSequence? = null
    private var customView: View? = null
    private var finished = false

    init {
        type = TYPE_FLOATING
    }

    fun start(): Boolean = callback.onCreateActionMode(this, popup.menu)

    override fun setTitle(title: CharSequence?) {
        titleText = title
    }

    override fun setTitle(resId: Int) = Unit

    override fun setSubtitle(subtitle: CharSequence?) {
        subtitleText = subtitle
    }

    override fun setSubtitle(resId: Int) = Unit

    override fun setCustomView(view: View?) {
        customView = view
    }

    override fun invalidate() {
        if (!finished) callback.onPrepareActionMode(this, popup.menu)
    }

    override fun finish() {
        if (finished) return
        finished = true
        callback.onDestroyActionMode(this)
    }

    override fun getMenu(): Menu = popup.menu

    override fun getTitle(): CharSequence? = titleText

    override fun getSubtitle(): CharSequence? = subtitleText

    override fun getCustomView(): View? = customView

    override fun getMenuInflater(): MenuInflater = popup.menuInflater
}
