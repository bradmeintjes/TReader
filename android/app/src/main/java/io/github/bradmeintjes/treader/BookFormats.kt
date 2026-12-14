package io.github.bradmeintjes.treader

/** The book formats TReader reads, shared by intents, downloads and torrents. */
object BookFormats {
    val extensions = listOf("epub", "pdf", "mobi", "azw3", "fb2", "cbz")

    private val mimeTypes = mapOf(
        "application/epub+zip" to "epub",
        "application/pdf" to "pdf",
        "application/x-mobipocket-ebook" to "mobi",
        "application/vnd.amazon.ebook" to "azw3",
        "application/vnd.amazon.mobi8-ebook" to "azw3",
        "application/x-fictionbook+xml" to "fb2",
        "application/x-fictionbook" to "fb2",
        "application/vnd.comicbook+zip" to "cbz",
        "application/x-cbz" to "cbz",
    )

    /** Format from a file name or URL path, ignoring case and any query string. */
    fun fromName(name: String): String? {
        val path = name.substringBefore('?').substringBefore('#')
        val ext = path.substringAfterLast('.', "").lowercase()
        return ext.takeIf { it in extensions }
    }

    fun fromMime(mime: String?): String? = mime?.lowercase()?.substringBefore(';')?.trim()?.let { mimeTypes[it] }
}
