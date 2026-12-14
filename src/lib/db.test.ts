import { beforeEach, describe, expect, it } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { bookmarks, books, getSetting, resetDbForTests, setSetting, type BookRecord } from './db'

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
