// IndexedDB: book records, progress, bookmarks, downloads and settings.
// Book files themselves live in the filesystem (see files.ts).
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'

export type BookFormat = 'epub' | 'pdf' | 'mobi' | 'azw3' | 'fb2' | 'cbz'

export interface BookRecord {
  /** SHA-256 of the file, so re-importing the same file keeps progress. */
  id: string
  title: string
  author: string
  format: BookFormat
  size: number
  /** File name in the book store. */
  file: string
  /** Cover thumbnail (JPEG), if the book has one. */
  cover?: Blob
  /** Where the cover came from: the book file, or an image the reader picked. */
  coverSource?: 'file' | 'custom'
  addedAt: number
  openedAt?: number
  /** 0..1 */
  progress: number
  finished?: boolean
  /** When it was marked finished (for reading stats). */
  finishedAt?: number
  /** EPUB CFI or "page:N" for PDF. */
  position?: string
  demo?: boolean
  /** Removed from the library. The record stays so a re-import keeps progress and bookmarks. */
  removedAt?: number
  /** Human-readable place, e.g. "Chapter 3 · 10 of 304". */
  where?: string
  /** The book's own summary (blurb) as plain text; '' when it has none, unset until read. */
  description?: string
  /** Series name ('' when none, unset until read) and the book's number in it. */
  series?: string
  seriesIndex?: number
}

export interface BookmarkRecord {
  id: string
  bookId: string
  position: string
  /** Chapter title when the bookmark was made. */
  label: string
  page?: number
  excerpt: string
  createdAt: number
}

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink'

export interface HighlightRecord {
  id: string
  bookId: string
  /** EPUB CFI of the highlighted range. */
  cfi: string
  text: string
  color: HighlightColor
  note?: string
  /** Chapter title and page when the highlight was made. */
  chapter: string
  page: number
  createdAt: number
}

/** Reading time for one book on one day (local date). */
export interface ReadingDay {
  /** `${day}|${bookId}` */
  id: string
  /** Local date, YYYY-MM-DD. */
  day: string
  bookId: string
  ms: number
  pages: number
  sessions: number
}

export interface DownloadRecord {
  id: string
  kind: 'http' | 'magnet'
  url: string
  title: string
  status: 'queued' | 'running' | 'failed' | 'done'
  progress: number
  error?: string
  createdAt: number
  /** Torrents: how many ebooks it holds, and the books already in the library (each once). */
  books?: number
  delivered?: Delivered[]
  /** When a torrent last finished; it then stays listed under Finished. */
  finishedAt?: number
}

/** A book a download has put in the library; duplicate = it was there before. */
export interface Delivered {
  id: string
  duplicate: boolean
  /** Torrents: the book's path inside the torrent. */
  source?: string
}

interface TReaderDB extends DBSchema {
  books: { key: string; value: BookRecord; indexes: { openedAt: number; addedAt: number } }
  bookmarks: { key: string; value: BookmarkRecord; indexes: { bookId: string } }
  downloads: { key: string; value: DownloadRecord }
  highlights: { key: string; value: HighlightRecord; indexes: { bookId: string } }
  reading: { key: string; value: ReadingDay; indexes: { day: string } }
  settings: { key: string; value: unknown }
}

export const DB_NAME = 'treader'
export const DB_VERSION = 3

let dbPromise: Promise<IDBPDatabase<TReaderDB>> | null = null

export function db(): Promise<IDBPDatabase<TReaderDB>> {
  dbPromise ??= openDB<TReaderDB>(DB_NAME, DB_VERSION, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        const books = d.createObjectStore('books', { keyPath: 'id' })
        books.createIndex('openedAt', 'openedAt')
        books.createIndex('addedAt', 'addedAt')
        const marks = d.createObjectStore('bookmarks', { keyPath: 'id' })
        marks.createIndex('bookId', 'bookId')
        d.createObjectStore('downloads', { keyPath: 'id' })
        d.createObjectStore('settings')
      }
      if (oldVersion < 2) {
        d.createObjectStore('highlights', { keyPath: 'id' }).createIndex('bookId', 'bookId')
      }
      if (oldVersion < 3) {
        d.createObjectStore('reading', { keyPath: 'id' }).createIndex('day', 'day')
      }
    },
  })
  return dbPromise
}

/** For tests: forget the open connection. */
export async function resetDbForTests() {
  if (dbPromise) (await dbPromise).close()
  dbPromise = null
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const v = await (await db()).get('settings', key)
  return v === undefined ? fallback : (v as T)
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await (await db()).put('settings', value, key)
}

export const books = {
  async all(): Promise<BookRecord[]> {
    return (await db()).getAll('books')
  },
  async get(id: string) {
    return (await db()).get('books', id)
  },
  async put(b: BookRecord) {
    await (await db()).put('books', b)
  },
  async remove(id: string) {
    const d = await db()
    const tx = d.transaction(['books', 'bookmarks', 'highlights'], 'readwrite')
    await tx.objectStore('books').delete(id)
    for (const store of ['bookmarks', 'highlights'] as const) {
      const keys = await tx.objectStore(store).index('bookId').getAllKeys(id)
      for (const key of keys) await tx.objectStore(store).delete(key)
    }
    await tx.done
  },
}

export const bookmarks = {
  async forBook(bookId: string): Promise<BookmarkRecord[]> {
    const list = await (await db()).getAllFromIndex('bookmarks', 'bookId', bookId)
    return list.sort((a, b) => b.createdAt - a.createdAt)
  },
  async put(m: BookmarkRecord) {
    await (await db()).put('bookmarks', m)
  },
  async remove(id: string) {
    await (await db()).delete('bookmarks', id)
  },
}

export const highlights = {
  /** In reading order is up to the caller; this is oldest first. */
  async forBook(bookId: string): Promise<HighlightRecord[]> {
    const list = await (await db()).getAllFromIndex('highlights', 'bookId', bookId)
    return list.sort((a, b) => a.createdAt - b.createdAt)
  },
  async put(h: HighlightRecord) {
    await (await db()).put('highlights', h)
  },
  async remove(id: string) {
    await (await db()).delete('highlights', id)
  },
}

export const readingDays = {
  async all(): Promise<ReadingDay[]> {
    return (await db()).getAll('reading')
  },
  /** Add time and pages to a book's day. */
  async add(day: string, bookId: string, add: { ms: number; pages: number; sessions: number }) {
    const d = await db()
    const tx = d.transaction('reading', 'readwrite')
    const id = `${day}|${bookId}`
    const was = (await tx.store.get(id)) ?? { id, day, bookId, ms: 0, pages: 0, sessions: 0 }
    await tx.store.put({ ...was, ms: was.ms + add.ms, pages: was.pages + add.pages, sessions: was.sessions + add.sessions })
    await tx.done
  },
}
