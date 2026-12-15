import { beforeEach, describe, expect, it } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { resetDbForTests } from './db'
import { Library, type LibraryDeps } from './library.svelte'

let stored: Map<string, Uint8Array>
let clock: number
let lib: Library
let descriptionReads = 0

const deps = (): LibraryDeps => ({
  readMeta: async (f) => ({
    title: f.name.startsWith('x') ? '' : 'Meta ' + f.name,
    author: 'Someone',
    description: f.name.startsWith('x') ? '' : 'About ' + f.name,
    series: '',
  }),
  readExtras: async () => {
    descriptionReads++
    return { description: 'Read later', series: 'Saga', seriesIndex: 2 }
  },
  files: {
    read: async (n) => stored.get(n)!,
    write: async (n, d) => void stored.set(n, d),
    remove: async (n) => void stored.delete(n),
    exists: async (n) => stored.has(n),
  },
  now: () => ++clock,
})

const pdf = (body: string, name = 'a.pdf') => new File([new TextEncoder().encode('%PDF-1.4 ' + body)], name)

beforeEach(async () => {
  await resetDbForTests()
  globalThis.indexedDB = new IDBFactory()
  stored = new Map()
  clock = 0
  descriptionReads = 0
  lib = new Library(deps())
  await lib.load()
})

describe('library import', () => {
  it('adds a book with metadata and stores its file by hash', async () => {
    const r = await lib.importFile(pdf('one'))
    expect(r.status).toBe('added')
    if (r.status !== 'added') return
    expect(r.book.title).toBe('Meta a.pdf')
    expect(r.book.format).toBe('pdf')
    expect(stored.has(r.book.file)).toBe(true)
    expect(lib.visible).toHaveLength(1)
  })

  it('falls back to the file name for the title', async () => {
    const r = await lib.importFile(pdf('two', 'x_Some_Book.pdf'))
    expect(r.status === 'added' && r.book.title).toBe('x Some Book')
  })

  it('rejects unsupported files', async () => {
    const r = await lib.importFile(new File(['hello'], 'notes.txt'))
    expect(r.status).toBe('unsupported')
    expect(lib.visible).toHaveLength(0)
  })

  it('does not duplicate the same file', async () => {
    await lib.importFile(pdf('same'))
    const r = await lib.importFile(pdf('same', 'renamed.pdf'))
    expect(r.status).toBe('duplicate')
    expect(lib.visible).toHaveLength(1)
  })

  it('keeps progress when a removed book is imported again', async () => {
    const r = await lib.importFile(pdf('keep'))
    if (r.status !== 'added') throw new Error()
    await lib.update(r.book.id, { progress: 0.4, position: 'page:7' })
    await lib.remove(r.book.id)
    expect(lib.visible).toHaveLength(0)
    expect(stored.size).toBe(0)

    const again = await lib.importFile(pdf('keep'))
    expect(again.status).toBe('restored')
    expect(lib.visible).toHaveLength(1)
    expect(lib.visible[0].progress).toBe(0.4)
    expect(lib.visible[0].position).toBe('page:7')
  })

  it('marks finished and unfinished', async () => {
    const r = await lib.importFile(pdf('fin'))
    if (r.status !== 'added') throw new Error()
    await lib.setFinished(r.book.id, true)
    expect(lib.get(r.book.id)?.progress).toBe(1)
    await lib.setFinished(r.book.id, false)
    expect(lib.get(r.book.id)?.finished).toBe(false)
  })

  it('picks the most recently opened unfinished book to continue', async () => {
    const a = await lib.importFile(pdf('a'))
    const b = await lib.importFile(pdf('b'))
    if (a.status !== 'added' || b.status !== 'added') throw new Error()
    expect(lib.current).toBeUndefined()
    await lib.update(a.book.id, { openedAt: 100 })
    await lib.update(b.book.id, { openedAt: 200 })
    expect(lib.current?.id).toBe(b.book.id)
    await lib.setFinished(b.book.id, true)
    expect(lib.current?.id).toBe(a.book.id)
    expect(lib.visible[0].id).toBe(b.book.id)
  })

  it('survives a reload from the database', async () => {
    await lib.importFile(pdf('persist'))
    const again = new Library(deps())
    await again.load()
    expect(again.visible).toHaveLength(1)
  })
})

describe('book summaries', () => {
  it('keeps the summary from import and reads it from the file only once for older books', async () => {
    const r = await lib.importFile(pdf('one'))
    if (r.status !== 'added') throw new Error(r.status)
    expect(await lib.description(r.book.id)).toBe('About a.pdf')
    expect(descriptionReads).toBe(0)

    // A book added before summaries were kept.
    await lib.update(r.book.id, { description: undefined })
    expect(await lib.description(r.book.id)).toBe('Read later')
    expect(await lib.description(r.book.id)).toBe('Read later')
    expect(descriptionReads).toBe(1)
  })

  it('stores an empty summary for a book without one', async () => {
    const r = await lib.importFile(pdf('two', 'x.pdf'))
    if (r.status !== 'added') throw new Error(r.status)
    expect(r.book.description).toBe('')
    expect(await lib.description(r.book.id)).toBe('')
  })
})

describe('series backfill', () => {
  it('fills in the series of older books once, keeping anything set by hand', async () => {
    const a = await lib.importFile(pdf('a', 'a.pdf'))
    const b = await lib.importFile(pdf('b', 'b.pdf'))
    if (a.status !== 'added' || b.status !== 'added') throw new Error('import')
    await lib.update(a.book.id, { series: undefined, description: undefined })
    await lib.update(b.book.id, { series: undefined, description: 'Mine' })
    await lib.backfill()
    expect(lib.get(a.book.id)).toMatchObject({ series: 'Saga', seriesIndex: 2, description: 'Read later' })
    expect(lib.get(b.book.id)).toMatchObject({ series: 'Saga', description: 'Mine' })
    await lib.backfill()
    expect(descriptionReads).toBe(2)
  })
})
