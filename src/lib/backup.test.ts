import { beforeEach, describe, expect, it } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { bookmarks, books, getSetting, highlights, readingDays, resetDbForTests, setSetting, type BookRecord } from './db'
import {
  LAST_BACKUP_KEY,
  applyManifest,
  buildManifest,
  lastBackupLabel,
  parseManifest,
  unzipBackup,
  zipBackup,
} from './backup'

const book = (id: string, extra: Partial<BookRecord> = {}): BookRecord => ({
  id,
  title: 'T ' + id,
  author: 'A',
  format: 'epub',
  size: 10,
  file: id + '.epub',
  addedAt: 1,
  progress: 0,
  ...extra,
})

const mark = (id: string, bookId: string) => ({
  id,
  bookId,
  position: 'cfi',
  label: 'Chapter 1',
  excerpt: '…',
  createdAt: 5,
})

beforeEach(async () => {
  await resetDbForTests()
  globalThis.indexedDB = new IDBFactory()
})

const fresh = async () => {
  await resetDbForTests()
  globalThis.indexedDB = new IDBFactory()
}
const allFiles = async () => true

describe('backup manifest', () => {
  it('holds shelf books with covers, their bookmarks and settings, not removed books', async () => {
    await books.put(book('a', { progress: 0.4 }))
    await books.put(book('gone', { removedAt: 9 }))
    await bookmarks.put(mark('m1', 'a'))
    await bookmarks.put(mark('m2', 'gone'))
    await setSetting('app.darkMode', 'on')
    await setSetting(LAST_BACKUP_KEY, 123)

    const m = await buildManifest(1000)
    expect(m.app).toBe('TReader')
    expect(m.createdAt).toBe(1000)
    expect(m.books.map((b) => b.id)).toEqual(['a'])
    expect(m.bookmarks.map((x) => x.id)).toEqual(['m1'])
    expect(m.settings).toEqual({ 'app.darkMode': 'on' })
  })

  it('restores everything onto an empty device', async () => {
    await books.put(book('a', { progress: 0.4, position: 'x' }))
    await bookmarks.put(mark('m1', 'a'))
    await setSetting('reading', { size: 22 })
    const m = JSON.parse(JSON.stringify(await buildManifest()))
    m.books[0].cover = 'AQID'

    await fresh()
    const s = await applyManifest(parseManifest(JSON.stringify(m)), allFiles)
    expect(s).toEqual({ added: 1, updated: 0, bookmarks: 1, highlights: 0 })
    const a = (await books.get('a'))!
    expect(a.progress).toBe(0.4)
    expect(a.position).toBe('x')
    expect(a.cover).toBeTruthy()
    expect(await bookmarks.forBook('a')).toHaveLength(1)
    expect(await getSetting('reading', {})).toEqual({ size: 22 })
  })

  it('carries highlights and notes, and reads older backups that have none', async () => {
    await books.put(book('a'))
    await highlights.put({ id: 'h1', bookId: 'a', cfi: 'c', text: 'Truth', color: 'green', note: 'Famous', chapter: 'Chapter 1', page: 1, createdAt: 3 })
    const m = JSON.parse(JSON.stringify(await buildManifest()))
    expect(m.highlights).toHaveLength(1)

    await fresh()
    const s = await applyManifest(parseManifest(JSON.stringify(m)), allFiles)
    expect(s.highlights).toBe(1)
    expect((await highlights.forBook('a'))[0]).toMatchObject({ text: 'Truth', color: 'green', note: 'Famous' })

    delete m.highlights
    await fresh()
    expect((await applyManifest(parseManifest(JSON.stringify(m)), allFiles)).highlights).toBe(0)
  })

  it('carries reading time, keeping the larger count for a day', async () => {
    await books.put(book('a'))
    await readingDays.add('2026-12-14', 'a', { ms: 600_000, pages: 12, sessions: 1 })
    await readingDays.add('2026-12-15', 'a', { ms: 60_000, pages: 1, sessions: 1 })
    const m = JSON.parse(JSON.stringify(await buildManifest()))

    await fresh()
    await readingDays.add('2026-12-15', 'a', { ms: 900_000, pages: 20, sessions: 2 })
    await applyManifest(parseManifest(JSON.stringify(m)), allFiles)
    const days = (await readingDays.all()).sort((x, y) => x.day.localeCompare(y.day))
    expect(days.map((d) => [d.day, d.ms])).toEqual([
      ['2026-12-14', 600_000],
      ['2026-12-15', 900_000],
    ])
  })

  it('keeps whichever copy of a book was read more recently', async () => {
    await books.put(book('old', { openedAt: 10, progress: 0.1 }))
    await books.put(book('new', { openedAt: 50, progress: 0.5 }))
    const m = await buildManifest()

    await fresh()
    await books.put(book('old', { openedAt: 20, progress: 0.2 }))
    await books.put(book('new', { openedAt: 30, progress: 0.3 }))
    const s = await applyManifest(m, allFiles)
    expect(s.updated).toBe(1)
    expect((await books.get('old'))!.progress).toBe(0.2)
    expect((await books.get('new'))!.progress).toBe(0.5)
  })

  it('brings back a removed book and skips books whose file is missing', async () => {
    await books.put(book('a'))
    await books.put(book('b'))
    const m = await buildManifest()

    await fresh()
    await books.put(book('a', { removedAt: 3 }))
    const s = await applyManifest(m, async (name) => name === 'a.epub')
    expect(s.added).toBe(1)
    expect((await books.get('a'))!.removedAt).toBeUndefined()
    expect(await books.get('b')).toBeUndefined()
  })

  it('rejects files that are not backups', () => {
    expect(() => parseManifest('nope')).toThrow('not a TReader backup')
    expect(() => parseManifest('{"app":"Other","books":[]}')).toThrow('not a TReader backup')
    expect(() => parseManifest('{"app":"TReader","version":99,"books":[]}')).toThrow('newer TReader')
    expect(() => unzipBackup(new Uint8Array([1, 2, 3]))).toThrow('not a TReader backup')
  })
})

describe('backup zip', () => {
  it('round-trips the manifest and book files', async () => {
    await books.put(book('a'))
    const m = await buildManifest(7)
    const zip = zipBackup(m, new Map([['a.epub', new Uint8Array([9, 8, 7])]]))
    const back = unzipBackup(zip)
    expect(back.manifest.createdAt).toBe(7)
    expect([...back.files.keys()]).toEqual(['a.epub'])
    expect(back.files.get('a.epub')).toEqual(new Uint8Array([9, 8, 7]))
  })
})

describe('lastBackupLabel', () => {
  const now = new Date(2026, 11, 14, 15, 0).getTime()
  it('reads naturally', () => {
    expect(lastBackupLabel(null, now)).toBe('Never backed up')
    expect(lastBackupLabel(new Date(2026, 11, 14, 9, 0).getTime(), now)).toBe('Last backup: today')
    expect(lastBackupLabel(new Date(2026, 11, 13, 22, 0).getTime(), now)).toBe('Last backup: yesterday')
    expect(lastBackupLabel(new Date(2026, 11, 12, 8, 0).getTime(), now)).toBe('Last backup: 2 days ago')
  })
})
