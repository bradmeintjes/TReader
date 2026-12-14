package io.github.bradmeintjes.treader

import android.content.Context
import org.libtorrent4j.Priority
import org.libtorrent4j.SessionManager
import org.libtorrent4j.TorrentHandle
import org.libtorrent4j.TorrentInfo
import org.libtorrent4j.swig.torrent_flags_t
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * libtorrent4j session for magnet links. For each job: fetch the metadata, pick the one
 * book file, download only that file, move it out, then drop the torrent and its data.
 */
object TorrentEngine {
    interface Listener {
        fun onProgress(id: String, title: String, received: Long, total: Long)
        fun onDone(id: String, path: String, name: String)
        fun onError(id: String, message: String)
        fun onIdle()
    }

    private class Job(val id: String, val magnet: String, var title: String, val keepSharing: Boolean) {
        @Volatile var cancelled = false
        @Volatile var handle: TorrentHandle? = null
        @Volatile var progress = 0.0
    }

    var listener: Listener? = null
    private val jobs = ConcurrentHashMap<String, Job>()
    /** Finished torrents still seeding ("Keep sharing after download"), with their data dirs. */
    private val seeding = ConcurrentHashMap<String, Pair<TorrentHandle, File>>()
    private val pool = Executors.newCachedThreadPool()
    private var session: SessionManager? = null

    /** Minutes with no peers and no progress before giving up. */
    private const val STALL_MINUTES = 5
    private const val METADATA_TIMEOUT_S = 180

    val activeCount get() = jobs.size

    fun progressSummary(): Pair<String, Int>? {
        val j = jobs.values.firstOrNull() ?: return null
        return j.title to (j.progress * 100).toInt()
    }

    @Synchronized
    private fun session(): SessionManager =
        session ?: SessionManager(false).also { it.start(); session = it }

    fun start(context: Context, id: String, magnet: String, title: String, keepSharing: Boolean = false) {
        if (jobs.containsKey(id)) return
        val job = Job(id, magnet, title, keepSharing)
        jobs[id] = job
        val root = File(context.cacheDir, "torrents/$id")
        val out = File(context.cacheDir, "downloads/$id")
        pool.execute { run(job, root, out) }
    }

    fun cancel(id: String) {
        val job = jobs.remove(id) ?: return
        job.cancelled = true
        job.handle?.let { h -> runCatching { session?.remove(h) } }
        if (jobs.isEmpty()) listener?.onIdle()
    }

    private fun finish(job: Job) {
        jobs.remove(job.id)
        if (jobs.isEmpty()) {
            listener?.onIdle()
            stopSessionIfUnused()
        }
    }

    @Synchronized
    private fun stopSessionIfUnused() {
        // Nothing left to fetch or share: stop the session so it doesn't keep the radio busy.
        if (jobs.isEmpty() && seeding.isEmpty()) {
            session?.stop()
            session = null
        }
    }

    /** Stop sharing every finished torrent and delete its data. */
    fun stopSeeding() {
        for ((id, entry) in seeding) {
            seeding.remove(id)
            runCatching { session?.remove(entry.first) }
            entry.second.deleteRecursively()
        }
        stopSessionIfUnused()
    }

    private fun run(job: Job, root: File, out: File) {
        try {
            root.deleteRecursively()
            root.mkdirs()
            val s = session()
            listener?.onProgress(job.id, job.title, 0, 0)
            val meta = s.fetchMagnet(job.magnet, METADATA_TIMEOUT_S, root)
                ?: throw TorrentError("Not enough peers")
            if (job.cancelled) return
            val info = TorrentInfo.bdecode(meta)
            val files = info.files()
            val candidates = (0 until files.numFiles()).map { BookPicker.Candidate(files.filePath(it), files.fileSize(it)) }
            val index = BookPicker.choose(candidates) ?: throw TorrentError("No valid book file")
            val size = files.fileSize(index)
            if (root.usableSpace < size + 20L * 1024 * 1024) throw TorrentError("Not enough storage")
            job.title = info.name().ifBlank { job.title }

            val priorities = Array(files.numFiles()) { if (it == index) Priority.DEFAULT else Priority.IGNORE }
            s.download(info, root, null, priorities, null, torrent_flags_t())
            var handle: TorrentHandle? = null
            for (i in 0 until 50) {
                handle = s.find(info.infoHash())
                if (handle != null && handle.isValid) break
                Thread.sleep(100)
            }
            handle ?: throw TorrentError("Download failed")
            job.handle = handle

            var lastProgressAt = System.currentTimeMillis()
            var lastDone = -1L
            while (!job.cancelled) {
                val done = handle.fileProgress().getOrElse(index) { 0L }
                job.progress = if (size > 0) done.toDouble() / size else 0.0
                listener?.onProgress(job.id, job.title, done, size)
                if (done >= size) break
                val st = handle.status()
                if (done != lastDone) {
                    lastDone = done
                    lastProgressAt = System.currentTimeMillis()
                } else if (st.numPeers() == 0 &&
                    System.currentTimeMillis() - lastProgressAt > STALL_MINUTES * 60_000L
                ) {
                    throw TorrentError("Not enough peers")
                }
                if (st.errorCode()?.isError == true) {
                    val msg = st.errorCode().message ?: ""
                    throw TorrentError(if (msg.contains("space", true)) "Not enough storage" else "Download failed")
                }
                Thread.sleep(1000)
            }
            if (job.cancelled) return
            handle.flushCache()
            if (!job.keepSharing) {
                runCatching { s.remove(handle) }
                Thread.sleep(500)
            }
            val src = File(root, files.filePath(index))
            out.deleteRecursively()
            out.mkdirs()
            val name = DownloadNames.sanitize(src.name)
            val dest = File(out, name)
            if (job.keepSharing) {
                src.copyTo(dest, overwrite = true)
                seeding[job.id] = handle to root
            } else if (!src.renameTo(dest)) {
                src.copyTo(dest, overwrite = true)
            }
            finish(job)
            listener?.onDone(job.id, dest.absolutePath, name)
        } catch (e: TorrentError) {
            if (!job.cancelled) {
                job.handle?.let { h -> runCatching { session?.remove(h) } }
                finish(job)
                listener?.onError(job.id, e.message ?: "Download failed")
            }
        } catch (e: Throwable) {
            if (!job.cancelled) {
                job.handle?.let { h -> runCatching { session?.remove(h) } }
                finish(job)
                listener?.onError(job.id, "Download failed")
            }
        } finally {
            if (!seeding.containsKey(job.id)) root.deleteRecursively()
        }
    }
}

class TorrentError(message: String) : Exception(message)

/** Chooses the one book file in a torrent. */
object BookPicker {
    data class Candidate(val path: String, val size: Long)

    /** Preferred formats first; ties go to the larger file. */
    private val preference = listOf("epub", "azw3", "mobi", "fb2", "pdf", "cbz")

    fun choose(files: List<Candidate>): Int? =
        files.withIndex()
            .mapNotNull { (i, f) -> BookFormats.fromName(f.path)?.let { Triple(i, preference.indexOf(it), f.size) } }
            .filter { it.third > 0 }
            .sortedWith(compareBy<Triple<Int, Int, Long>> { it.second }.thenByDescending { it.third })
            .firstOrNull()?.first
}
