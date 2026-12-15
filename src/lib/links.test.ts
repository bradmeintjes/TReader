import { describe, expect, it } from 'vitest'
import { linkHint, parseLink } from './links'

describe('parseLink', () => {
  it('reads magnet links', () => {
    const m = parseLink('magnet:?xt=urn:btih:5A8CE26E8A19A877D8CCC927FCC18E34E1F5FF67&dn=Emma+-+Jane+Austen&tr=udp://x')
    expect(m).toEqual({
      kind: 'magnet',
      url: expect.any(String),
      hash: '5a8ce26e8a19a877d8ccc927fcc18e34e1f5ff67',
      title: 'Emma - Jane Austen',
    })
    expect(parseLink('magnet:?xt=urn:btih:ABCDEFGHIJKLMNOPQRSTUVWXYZ234567')?.kind).toBe('magnet')
  })

  it('rejects magnet links without a valid hash', () => {
    expect(parseLink('magnet:?dn=nothing')).toBeNull()
    expect(parseLink('magnet:?xt=urn:btih:123')).toBeNull()
  })

  it('reads direct links', () => {
    expect(parseLink(' https://example.org/books/Great_Expectations.epub?x=1 ')).toEqual({
      kind: 'http',
      url: 'https://example.org/books/Great_Expectations.epub?x=1',
      title: 'Great Expectations',
      format: 'epub',
    })
    expect(parseLink('https://example.org/dl/My%20Book.pdf')).toMatchObject({ title: 'My Book', format: 'pdf' })
    expect(parseLink('https://example.org/download?id=3')).toMatchObject({ kind: 'http', format: null })
  })

  it('rejects other things', () => {
    expect(parseLink('ftp://x/a.epub')).toBeNull()
    expect(parseLink('hello')).toBeNull()
  })
})

describe('linkHint', () => {
  it('explains what will happen', () => {
    expect(linkHint('')).toEqual({ ok: false, message: '' })
    expect(linkHint('https://x.org/a.mobi').message).toBe('Direct download, MOBI file.')
    expect(linkHint('magnet:?xt=urn:btih:5a8ce26e8a19a877d8ccc927fcc18e34e1f5ff67').ok).toBe(true)
    expect(linkHint('https://x.org/page.html').ok).toBe(false)
  })
})

import { finishedNote, torrentNote } from './links'

describe('torrentNote', () => {
  it('says what the torrent holds and how much is in the library', () => {
    expect(torrentNote(undefined, undefined, null)).toBe('Finding peers…')
    expect(torrentNote(1, 0, null)).toBe('1 book · Starting…')
    expect(torrentNote(5, 0, '12%')).toBe('5 books · 12%')
    expect(torrentNote(5, 2, '47%')).toBe('2 of 5 books added · 47%')
  })
})

describe('finishedNote', () => {
  it('says how much of a finished torrent is in the library', () => {
    expect(finishedNote(15, 15)).toBe('All 15 books in library')
    expect(finishedNote(15, 12)).toBe('12 of 15 in library')
    expect(finishedNote(1, 1)).toBe('In your library')
    expect(finishedNote(1, 0)).toBe('Not in your library')
  })
  it('never counts past the torrent', () => {
    expect(torrentNote(5, 9, '10%')).toBe('5 of 5 books added · 10%')
  })
})
