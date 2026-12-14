package io.github.bradmeintjes.treader

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.util.concurrent.Executors
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

/**
 * Where book files live: app storage (default) or a folder the user picked, through the
 * Storage Access Framework. Also writes and reads backup zips, so book bytes never cross
 * the JS bridge. The web layer always writes new books into app storage first and then
 * calls adopt(), which moves them into the picked folder when there is one.
 */
@CapacitorPlugin(name = "BookStore")
class BookStorePlugin : Plugin() {
    private val io = Executors.newSingleThreadExecutor()
    private val prefs get() = context.getSharedPreferences("treader", Context.MODE_PRIVATE)
    private val appDir get() = File(context.filesDir, "books")

    private var folder: Uri?
        get() = prefs.getString("bookFolder", null)?.let(Uri::parse)
        set(v) { prefs.edit().putString("bookFolder", v?.toString()).apply() }

    private fun background(call: PluginCall, work: () -> Unit) = io.execute {
        try {
            work()
        } catch (e: Exception) {
            call.reject(e.message ?: "Storage error")
        }
    }

    // ---- Folder -------------------------------------------------------------------------

    @PluginMethod
    fun info(call: PluginCall) {
        call.resolve(JSObject().put("folder", folder?.let { FolderNames.display(DocumentsContract.getTreeDocumentId(it)) }))
    }

    /** Pick a folder, then move the named books into it. */
    @PluginMethod
    fun pickFolder(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
                Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION,
        )
        startActivityForResult(call, intent, "folderPicked")
    }

    @ActivityCallback
    fun folderPicked(call: PluginCall?, result: ActivityResult) {
        call ?: return
        val tree = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || tree == null) {
            call.resolve(JSObject().put("cancelled", true))
            return
        }
        context.contentResolver.takePersistableUriPermission(
            tree, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
        )
        background(call) {
            val old = folder
            val names = names(call)
            for (name in names) {
                copyInto(tree, name, open(old, name) ?: continue)
            }
            // Only forget the old place once every book is safely in the new one.
            for (name in names) delete(old, name)
            folder = tree
            old?.takeIf { it != tree }?.let { releasePermission(it) }
            call.resolve(JSObject().put("folder", FolderNames.display(DocumentsContract.getTreeDocumentId(tree))))
        }
    }

    /** Move the named books back into app storage and forget the folder. */
    @PluginMethod
    fun useAppStorage(call: PluginCall) = background(call) {
        val old = folder ?: return@background call.resolve()
        val names = names(call)
        appDir.mkdirs()
        for (name in names) {
            val input = open(old, name) ?: continue
            input.use { inp -> File(appDir, name).outputStream().use { inp.copyTo(it) } }
        }
        for (name in names) delete(old, name)
        folder = null
        releasePermission(old)
        call.resolve()
    }

    private fun names(call: PluginCall): List<String> =
        call.getArray("names", JSArray())!!.toList<String>().filter { FolderNames.safe(it) }

    private fun releasePermission(uri: Uri) = runCatching {
        context.contentResolver.releasePersistableUriPermission(
            uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
        )
    }

    // ---- Files --------------------------------------------------------------------------

    /** Move a book the web layer just wrote into app storage to the picked folder, if any. */
    @PluginMethod
    fun adopt(call: PluginCall) = background(call) {
        val name = call.getString("name")?.takeIf { FolderNames.safe(it) } ?: return@background call.reject("name required")
        val tree = folder
        val local = File(appDir, name)
        if (tree != null && local.exists()) {
            copyInto(tree, name, local.inputStream())
            local.delete()
        }
        call.resolve()
    }

    /** A URI the WebView can fetch through Capacitor.convertFileSrc. */
    @PluginMethod
    fun locate(call: PluginCall) = background(call) {
        val name = call.getString("name")?.takeIf { FolderNames.safe(it) } ?: return@background call.reject("name required")
        val uri = find(folder, name) ?: return@background call.reject("missing")
        call.resolve(JSObject().put("uri", uri.toString()))
    }

    @PluginMethod
    fun exists(call: PluginCall) = background(call) {
        val name = call.getString("name")?.takeIf { FolderNames.safe(it) } ?: return@background call.reject("name required")
        call.resolve(JSObject().put("exists", find(folder, name) != null))
    }

    @PluginMethod
    fun remove(call: PluginCall) = background(call) {
        val name = call.getString("name")?.takeIf { FolderNames.safe(it) } ?: return@background call.reject("name required")
        delete(folder, name)
        File(appDir, name).delete()
        call.resolve()
    }

    private fun find(tree: Uri?, name: String): Uri? {
        if (tree == null) return File(appDir, name).takeIf { it.exists() }?.let(Uri::fromFile)
        val parent = DocumentsContract.getTreeDocumentId(tree)
        val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parent)
        context.contentResolver.query(
            children,
            arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME),
            null, null, null,
        )?.use { c ->
            while (c.moveToNext()) {
                if (c.getString(1) == name) return DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0))
            }
        }
        return null
    }

    private fun open(tree: Uri?, name: String): InputStream? {
        if (tree == null) return File(appDir, name).takeIf { it.exists() }?.inputStream()
        return find(tree, name)?.let { context.contentResolver.openInputStream(it) }
    }

    private fun create(tree: Uri?, name: String): OutputStream {
        if (tree == null) {
            appDir.mkdirs()
            return File(appDir, name).outputStream()
        }
        val target = find(tree, name) ?: run {
            val parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
            DocumentsContract.createDocument(context.contentResolver, parent, "application/octet-stream", name)
                ?: throw IllegalStateException("Could not write to the book folder")
        }
        return context.contentResolver.openOutputStream(target, "wt")
            ?: throw IllegalStateException("Could not write to the book folder")
    }

    private fun copyInto(tree: Uri?, name: String, input: InputStream) {
        input.use { inp -> create(tree, name).use { inp.copyTo(it) } }
    }

    private fun delete(tree: Uri?, name: String) {
        if (tree == null) {
            File(appDir, name).delete()
            return
        }
        find(tree, name)?.let { runCatching { DocumentsContract.deleteDocument(context.contentResolver, it) } }
    }

    // ---- Backup -------------------------------------------------------------------------

    private var pendingBackup: Pair<String, List<String>>? = null

    /** Ask where to save, then write backup.json and every named book into one zip. */
    @PluginMethod
    fun backup(call: PluginCall) {
        val manifest = call.getString("manifest") ?: return call.reject("manifest required")
        pendingBackup = manifest to names(call)
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/zip")
            .putExtra(Intent.EXTRA_TITLE, call.getString("fileName") ?: "TReader-backup.zip")
        startActivityForResult(call, intent, "backupTarget")
    }

    @ActivityCallback
    fun backupTarget(call: PluginCall?, result: ActivityResult) {
        call ?: return
        val target = result.data?.data
        val (manifest, names) = pendingBackup ?: return call.reject("No backup in progress")
        pendingBackup = null
        if (result.resultCode != Activity.RESULT_OK || target == null) {
            call.resolve(JSObject().put("cancelled", true))
            return
        }
        background(call) {
            val tree = folder
            val out = context.contentResolver.openOutputStream(target, "wt")
                ?: throw IllegalStateException("Could not write the backup")
            ZipOutputStream(out.buffered()).use { zip ->
                zip.putNextEntry(ZipEntry("backup.json"))
                zip.write(manifest.toByteArray())
                zip.closeEntry()
                // Books are already compressed; storing them keeps backups fast.
                zip.setLevel(0)
                for (name in names) {
                    val input = open(tree, name) ?: continue
                    zip.putNextEntry(ZipEntry("books/$name"))
                    input.use { it.copyTo(zip) }
                    zip.closeEntry()
                }
            }
            call.resolve(JSObject().put("cancelled", false))
        }
    }

    /** Ask for a backup zip, put its books into the book store, and return backup.json. */
    @PluginMethod
    fun restore(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/zip", "application/octet-stream"))
        startActivityForResult(call, intent, "restoreSource")
    }

    @ActivityCallback
    fun restoreSource(call: PluginCall?, result: ActivityResult) {
        call ?: return
        val source = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || source == null) {
            call.resolve(JSObject().put("cancelled", true))
            return
        }
        background(call) {
            val tree = folder
            var manifest: String? = null
            val input = context.contentResolver.openInputStream(source)
                ?: throw IllegalStateException("Could not open the backup")
            ZipInputStream(input.buffered()).use { zip ->
                while (true) {
                    val entry = zip.nextEntry ?: break
                    val path = entry.name
                    when {
                        entry.isDirectory -> {}
                        path == "backup.json" -> manifest = zip.readBytes().toString(Charsets.UTF_8)
                        path.startsWith("books/") -> {
                            val name = path.removePrefix("books/")
                            // Books already here are the same bytes (names are content hashes).
                            if (FolderNames.safe(name) && find(tree, name) == null) {
                                create(tree, name).use { zip.copyTo(it) }
                            }
                        }
                    }
                    zip.closeEntry()
                }
            }
            val json = manifest ?: return@background call.reject("This is not a TReader backup.")
            call.resolve(JSObject().put("cancelled", false).put("manifest", json))
        }
    }
}

object FolderNames {
    /** "primary:Documents/TReader" -> "Documents/TReader"; other providers keep their id's tail. */
    fun display(treeDocumentId: String): String {
        val tail = treeDocumentId.substringAfter(':', treeDocumentId)
        return tail.ifBlank { "Device storage" }
    }

    /** A plain file name: no path separators, no parent references. */
    fun safe(name: String): Boolean =
        name.isNotBlank() && !name.contains('/') && !name.contains('\\') && name != "." && name != ".."
}
