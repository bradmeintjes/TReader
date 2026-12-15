package io.github.bradmeintjes.treader

import android.content.Context
import org.libtorrent4j.Priority
import org.libtorrent4j.SessionManager
import org.libtorrent4j.SessionParams
import org.libtorrent4j.SettingsPack
import org.libtorrent4j.TorrentHandle
import org.libtorrent4j.TorrentInfo
import org.libtorrent4j.swig.settings_pack
import org.libtorrent4j.swig.torrent_flags_t
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * libtorrent4j session for magnet links. For each job: fetch the metadata, pick every book
 * file, download only those, hand each one over, then drop the torrent and its data.
 */
object TorrentEngine {
    interface Listener {
        /** [books] is how many ebooks the torrent holds (0 until the metadata arrives). */
        fun onProgress(id: String, title: String, received: Long, total: Long, books: Int)
        /** One book file finished while the rest of the torrent is still coming. */
        fun onFile(id: String, file: BookFile)
        /** The torrent finished; [files] are the books not already sent through onFile. */
        fun onDone(id: String, files: List<BookFile>)
        fun onError(id: String, message: String)
        fun onIdle()
    }

    private class Job(
        val id: String, val magnet: String, var title: String, val keepSharing: Boolean, val skip: Set<String>,
    ) {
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
        session ?: SessionManager(false).also { it.start(SessionParams(phoneSettings())); session = it }

    /**
     * libtorrent's defaults suit a desktop. On a phone they compete with the reader for CPU and
     * memory, so keep connections and disk/hash threads modest.
     */
    private fun phoneSettings(): SettingsPack = SettingsPack()
        .connectionsLimit(60)
        .activeDownloads(2)
        .setInteger(settings_pack.int_types.aio_threads.swigValue(), 2)
        .setInteger(settings_pack.int_types.hashing_threads.swigValue(), 1)

    /** [skip]: paths inside the torrent of books the library already has (a sync fetches the rest). */
    fun start(
        context: Context, id: String, magnet: String, title: String,
        keepSharing: Boolean = false, skip: Set<String> = emptySet(),
    ) {
        if (jobs.containsKey(id)) return
        val job = Job(id, magnet, title, keepSharing, skip)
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
            // Keep what an earlier run fetched: libtorrent checks it and carries on from there.
            root.mkdirs()
            val s = session()
            listener?.onProgress(job.id, job.title, 0, 0, 0)
            val meta = s.fetchMagnet(job.magnet, METADATA_TIMEOUT_S, root)
                ?: throw TorrentError("Not enough peers")
            if (job.cancelled) return
            val info = TorrentInfo.bdecode(meta)
            val files = info.files()
            val candidates = (0 until files.numFiles()).map { BookPicker.Candidate(files.filePath(it), files.fileSize(it)) }
            val all = BookPicker.chooseAll(candidates)
            if (all.isEmpty()) throw TorrentError("No valid book file")
            val wanted = all.filter { files.filePath(it) !in job.skip }
            job.title = info.name().ifBlank { job.title }
            if (wanted.isEmpty()) {
                // Every book is already in the library: nothing to fetch.
                listener?.onProgress(job.id, job.title, 1, 1, all.size)
                finish(job)
                listener?.onDone(job.id, emptyList())
                return
            }
            val size = wanted.sumOf { files.fileSize(it) }
            if (root.usableSpace < size + 20L * 1024 * 1024) throw TorrentError("Not enough storage")

            val chosen = wanted.toSet()
            val priorities = Array(files.numFiles()) { if (it in chosen) Priority.DEFAULT else Priority.IGNORE }
            s.download(info, root, null, priorities, null, torrent_flags_t())
            var handle: TorrentHandle? = null
            for (i in 0 until 50) {
                handle = s.find(info.infoHash())
                if (handle != null && handle.isValid) break
                Thread.sleep(100)
            }
            handle ?: throw TorrentError("Download failed")
            job.handle = handle

            out.deleteRecursively()
            out.mkdirs()
            val names = BookPicker.uniqueNames(wanted.map { DownloadNames.sanitize(File(files.filePath(it)).name) })
            val sent = mutableSetOf<Int>()

            var lastProgressAt = System.currentTimeMillis()
            var lastDone = -1L
            while (!job.cancelled) {
                if (!handle.isValid) { if (job.cancelled) return; throw TorrentError("Download failed") }
                val progress = handle.fileProgress()
                val done = wanted.sumOf { progress.getOrElse(it) { 0L } }
                job.progress = if (size > 0) done.toDouble() / size else 0.0
                listener?.onProgress(job.id, job.title, done, size, all.size)
                if (done >= size) break
                // Hand over each book as soon as its own file is complete.
                if (wanted.size > 1) {
                    for ((i, index) in wanted.withIndex()) {
                        if (i in sent || progress.getOrElse(index) { 0L } < files.fileSize(index)) continue
                        handle.flushCache()
                        Thread.sleep(300)
                        val dest = File(out, names[i])
                        File(root, files.filePath(index)).copyTo(dest, overwrite = true)
                        sent += i
                        listener?.onFile(job.id, BookFile(dest.absolutePath, names[i], files.filePath(index)))
                    }
                }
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
            val results = wanted.withIndex().filter { it.index !in sent }.map { (i, index) ->
                val src = File(root, files.filePath(index))
                val dest = File(out, names[i])
                if (job.keepSharing || !src.renameTo(dest)) src.copyTo(dest, overwrite = true)
                BookFile(dest.absolutePath, names[i], files.filePath(index))
            }
            if (job.keepSharing) seeding[job.id] = handle to root
            finish(job)
            listener?.onDone(job.id, results)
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

/** A finished book: where it was saved, its file name, and its path inside the torrent. */
data class BookFile(val path: String, val name: String, val source: String)

/** Chooses the book files in a torrent. */
object BookPicker {
    data class Candidate(val path: String, val size: Long)

    /** Every book file in the torrent (supported format, not empty), in torrent order. */
    fun chooseAll(files: List<Candidate>): List<Int> =
        files.withIndex().filter { (_, f) -> f.size > 0 && BookFormats.fromName(f.path) != null }.map { it.index }

    /** Names that are unique within one folder: "Emma.epub", "Emma (2).epub". */
    fun uniqueNames(names: List<String>): List<String> {
        val used = mutableSetOf<String>()
        return names.map { name ->
            var candidate = name
            var n = 2
            while (!used.add(candidate.lowercase())) {
                val dot = name.lastIndexOf('.')
                candidate = if (dot > 0) "${name.substring(0, dot)} ($n)${name.substring(dot)}" else "$name ($n)"
                n++
            }
            candidate
        }
    }
}
