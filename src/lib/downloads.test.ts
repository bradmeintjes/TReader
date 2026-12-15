import { describe, expect, it } from 'vitest'
import { deliver, finishedMessage, inLibrary, skipSources, visiblyMoved } from './downloads.svelte'

describe('finishedMessage', () => {
  const b = (title: string, duplicate = false) => ({ title, duplicate })
  it('names a single book', () => {
    expect(finishedMessage([b('Emma')])).toBe('Emma is in your library.')
    expect(finishedMessage([b('Emma', true)])).toBe('Emma is already in your library.')
  })
  it('counts several books from one torrent', () => {
    expect(finishedMessage([b('Emma'), b('Persuasion'), b('Sanditon')])).toBe('3 books are in your library.')
    expect(finishedMessage([b('Emma'), b('Persuasion', true)])).toBe('1 book is in your library. 1 was already there.')
    expect(finishedMessage([b('Emma', true), b('Persuasion', true)])).toBe('All 2 books are already in your library.')
  })
})

describe('deliver', () => {
  it('counts each book once, however often a resumed torrent hands it over', () => {
    let list = deliver(undefined, 'a', false)
    list = deliver(list, 'b', true)
    const again = deliver(list, 'a', true)
    expect(again).toBe(list)
    expect(list).toEqual([
      { id: 'a', duplicate: false },
      { id: 'b', duplicate: true },
    ])
  })
})

describe('visiblyMoved', () => {
  it('skips tiny steps but always shows the finish', () => {
    expect(visiblyMoved(0.1, 0.101)).toBe(false)
    expect(visiblyMoved(0.1, 0.106)).toBe(true)
    expect(visiblyMoved(0.999, 1)).toBe(true)
  })
})

describe('finished torrents', () => {
  const list = [
    { id: 'a', duplicate: false, source: 'Set/a.epub' },
    { id: 'b', duplicate: false, source: 'Set/b.epub' },
    { id: 'c', duplicate: true },
  ]
  const has = (id: string) => id !== 'b'

  it('counts the delivered books still in the library', () => {
    expect(inLibrary(list, has)).toBe(2)
    expect(inLibrary(undefined, has)).toBe(0)
  })

  it('skips only books that are still there and whose file it knows', () => {
    expect(skipSources(list, has)).toEqual(['Set/a.epub'])
  })

  it('learns the source of a book it already counted', () => {
    const next = deliver([{ id: 'c', duplicate: true }], 'c', false, 'Set/c.epub')
    expect(next).toEqual([{ id: 'c', duplicate: true, source: 'Set/c.epub' }])
  })
})
