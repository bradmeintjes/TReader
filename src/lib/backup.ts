// Backup and restore: one zip with backup.json (book records, progress, bookmarks,
// highlights and settings) plus books/<file> for every book on the shelf. On Android the zip is written
// and read natively (see BookStorePlugin.kt) so big libraries never cross the bridge;
// the web build (and the UI tests) zip in memory with fflate.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { db, type BookmarkRecord, type BookRecord, type HighlightRecord, type ReadingDay } from './db'
import { base64ToBytes, bytesToBase64 } from './files'

export const BACKUP_VERSION = 1
export const MANIFEST_NAME = 'backup.json'
export const LAST_BACKUP_KEY = 'backup.lastAt'

/** Settings that describe this device, not the reader's choices. */
const LOCAL_SETTINGS = new Set([LAST_BACKUP_KEY])

export type BackupBook = Omit<BookRecord, 'cover'> & { cover?: string }

export interface BackupManifest {
  app: 'TReader'
  version: number
  createdAt: number
  books: BackupBook[]
  bookmarks: BookmarkRecord[]
  /** Added after the first release; older backups have none. */
  highlights?: HighlightRecord[]
  /** Reading time per book and day (stats). */
  reading?: ReadingDay[]
  settings: Record<string, unknown>
}

export interface RestoreSummary {
  added: number
  updated: number
  bookmarks: number
  highlights: number
}

async function blobToBase64(b: Blob): Promise<string | undefined> {
  // A cover that can't be read is just left out; the book still restores.
  if (typeof b?.arrayBuffer !== 'function') return undefined
  return bytesToBase64(new Uint8Array(await b.arrayBuffer()))
}

/** Everything a restore needs except the book files themselves. */
export async function buildManifest(now = Date.now()): Promise<BackupManifest> {
  const d = await db()
  const shelf = (await d.getAll('books')).filter((b) => !b.removedAt)
  const ids = new Set(shelf.map((b) => b.id))
  const books: BackupBook[] = []
  for (const { cover, ...rest } of shelf) {
    const encoded = cover ? await blobToBase64(cover) : undefined
    books.push(encoded ? { ...rest, cover: encoded } : rest)
  }
  const marks = (await d.getAll('bookmarks')).filter((m) => ids.has(m.bookId))
  const marked = (await d.getAll('highlights')).filter((h) => ids.has(h.bookId))
  const reading = await d.getAll('reading')
  const settings: Record<string, unknown> = {}
  const keys = await d.getAllKeys('settings')
  for (const k of keys) {
    if (typeof k === 'string' && !LOCAL_SETTINGS.has(k)) settings[k] = await d.get('settings', k)
  }
  return { app: 'TReader', version: BACKUP_VERSION, createdAt: now, books, bookmarks: marks, highlights: marked, reading, settings }
}

export function parseManifest(text: string): BackupManifest {
  let m: BackupManifest
  try {
    m = JSON.parse(text)
  } catch {
    throw new Error('This is not a TReader backup.')
  }
  if (m?.app !== 'TReader' || !Array.isArray(m.books)) throw new Error('This is not a TReader backup.')
  if (m.version > BACKUP_VERSION) throw new Error('This backup is from a newer TReader. Update the app first.')
  return { ...m, bookmarks: m.bookmarks ?? [], highlights: m.highlights ?? [], reading: m.reading ?? [], settings: m.settings ?? {} }
}

/**
 * Merge a backup into this device. Books missing here (or removed) come back as they were
 * in the backup; books on both keep whichever was read more recently. Bookmarks are added,
 * and settings take the backup's values. `hasFile` says whether a book's file is now in
 * the book store, so records never point at missing files.
 */
export async function applyManifest(
  m: BackupManifest,
  hasFile: (name: string) => Promise<boolean>,
): Promise<RestoreSummary> {
  const d = await db()
  const summary: RestoreSummary = { added: 0, updated: 0, bookmarks: 0, highlights: 0 }
  const restored = new Set<string>()
  for (const { cover, ...b } of m.books) {
    if (!(await hasFile(b.file))) continue
    const record: BookRecord = { ...b, removedAt: undefined }
    if (cover) record.cover = new Blob([base64ToBytes(cover) as BlobPart], { type: 'image/jpeg' })
    const existing = await d.get('books', b.id)
    if (!existing || existing.removedAt) {
      await d.put('books', { ...existing, ...record })
      summary.added++
    } else if ((b.openedAt ?? 0) > (existing.openedAt ?? 0)) {
      const { progress, position, openedAt, finished, where } = record
      await d.put('books', { ...existing, progress, position, openedAt, finished, where })
      summary.updated++
    }
    restored.add(b.id)
  }
  for (const mark of m.bookmarks) {
    if (!restored.has(mark.bookId) || (await d.get('bookmarks', mark.id))) continue
    await d.put('bookmarks', mark)
    summary.bookmarks++
  }
  for (const h of m.highlights ?? []) {
    if (!restored.has(h.bookId)) continue
    const here = await d.get('highlights', h.id)
    // A highlight on both keeps this device's copy (its note may be newer).
    if (here) continue
    await d.put('highlights', h)
    summary.highlights++
  }
  // Reading time: keep the larger count for each book and day (it only ever grows).
  for (const r of m.reading ?? []) {
    const here = await d.get('reading', r.id)
    if (!here || r.ms > here.ms) await d.put('reading', r)
  }
  for (const [k, v] of Object.entries(m.settings)) {
    if (!LOCAL_SETTINGS.has(k)) await d.put('settings', v, k)
  }
  return summary
}

export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `TReader-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.zip`
}

/** Web build: the whole backup as one zip in memory. */
export function zipBackup(m: BackupManifest, files: Map<string, Uint8Array>): Uint8Array {
  const entries: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    [MANIFEST_NAME]: strToU8(JSON.stringify(m)),
  }
  // Books are already compressed (zip containers, PDFs), so store them as they are.
  for (const [name, bytes] of files) entries[`books/${name}`] = [bytes, { level: 0 }]
  return zipSync(entries)
}

export function unzipBackup(zip: Uint8Array): { manifest: BackupManifest; files: Map<string, Uint8Array> } {
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(zip)
  } catch {
    throw new Error('This is not a TReader backup.')
  }
  const json = entries[MANIFEST_NAME]
  if (!json) throw new Error('This is not a TReader backup.')
  const files = new Map<string, Uint8Array>()
  for (const [path, bytes] of Object.entries(entries)) {
    if (path.startsWith('books/') && path.length > 6 && !path.slice(6).includes('/')) files.set(path.slice(6), bytes)
  }
  return { manifest: parseManifest(strFromU8(json)), files }
}

/** "today", "yesterday", "3 days ago", or a date for anything older than a month. */
export function lastBackupLabel(at: number | null, now = Date.now()): string {
  if (!at) return 'Never backed up'
  const day = 86_400_000
  const startOfToday = new Date(now).setHours(0, 0, 0, 0)
  if (at >= startOfToday) return 'Last backup: today'
  const days = Math.ceil((startOfToday - at) / day)
  if (days <= 1) return 'Last backup: yesterday'
  if (days < 31) return `Last backup: ${days} days ago`
  return `Last backup: ${new Date(at).toLocaleDateString()}`
}
