import { beforeEach, describe, expect, it } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { openDB } from 'idb'
import { bookmarks, books, DB_NAME, getSetting, highlights, resetDbForTests, setSetting, type BookRecord, type HighlightRecord } from './db'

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

beforeEach(async () => {
  await resetDbForTests()
  globalThis.indexedDB = new IDBFactory()
})

describe('settings', () => {
  it('returns the fallback until set', async () => {
    expect(await getSetting('x', 'fallback')).toBe('fallback')
    await setSetting('x', 'on')
    expect(await getSetting('x', 'fallback')).toBe('on')
  })
})

describe('books', () => {
  it('stores and lists books', async () => {
    await books.put(book('a'))
    await books.put(book('b'))
    expect((await books.all()).map((b) => b.id).sort()).toEqual(['a', 'b'])
    expect((await books.get('a'))?.title).toBe('T a')
  })

  it('removing a book removes its bookmarks only', async () => {
    await books.put(book('a'))
    await books.put(book('b'))
    await bookmarks.put({ id: 'm1', bookId: 'a', position: 'x', label: '', excerpt: '', createdAt: 1 })
    await bookmarks.put({ id: 'm2', bookId: 'b', position: 'y', label: '', excerpt: '', createdAt: 2 })
    await books.remove('a')
    expect(await books.get('a')).toBeUndefined()
    expect(await bookmarks.forBook('a')).toEqual([])
    expect((await bookmarks.forBook('b')).map((m) => m.id)).toEqual(['m2'])
  })

  it('lists bookmarks newest first', async () => {
    await bookmarks.put({ id: 'old', bookId: 'a', position: '1', label: '', excerpt: '', createdAt: 1 })
    await bookmarks.put({ id: 'new', bookId: 'a', position: '2', label: '', excerpt: '', createdAt: 5 })
    expect((await bookmarks.forBook('a')).map((m) => m.id)).toEqual(['new', 'old'])
  })
})

const hl = (id: string, bookId: string, createdAt: number): HighlightRecord => ({
  id, bookId, cfi: 'epubcfi(/6/4!/4/2,/1:0,/1:5)', text: 'Hello', color: 'yellow', chapter: 'Chapter 1', page: 1, createdAt,
})

describe('highlights', () => {
  it('lists a book\'s highlights oldest first and removes them with the book', async () => {
    await books.put(book('a'))
    await books.put(book('b'))
    await highlights.put(hl('h2', 'a', 2))
    await highlights.put(hl('h1', 'a', 1))
    await highlights.put(hl('h3', 'b', 3))
    expect((await highlights.forBook('a')).map((h) => h.id)).toEqual(['h1', 'h2'])
    await books.remove('a')
    expect(await highlights.forBook('a')).toEqual([])
    expect((await highlights.forBook('b')).map((h) => h.id)).toEqual(['h3'])
  })

  it('upgrading from the first version keeps books and adds the highlights store', async () => {
    const old = await openDB(DB_NAME, 1, {
      upgrade(d) {
        d.createObjectStore('books', { keyPath: 'id' })
        d.createObjectStore('bookmarks', { keyPath: 'id' }).createIndex('bookId', 'bookId')
        d.createObjectStore('downloads', { keyPath: 'id' })
        d.createObjectStore('settings')
      },
    })
    await old.put('books', book('kept'))
    old.close()
    expect((await books.get('kept'))?.title).toBe('T kept')
    await highlights.put(hl('h', 'kept', 1))
    expect(await highlights.forBook('kept')).toHaveLength(1)
  })
})
