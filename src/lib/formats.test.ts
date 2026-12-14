import { describe, expect, it } from 'vitest'
import { detectFormat, formatFromName, formatSize, looksLike, sha256Hex, titleFromFileName } from './formats'

const enc = (s: string) => new TextEncoder().encode(s)

describe('formats', () => {
  it('reads the format from a name or URL', () => {
    expect(formatFromName('Book.EPUB')).toBe('epub')
    expect(formatFromName('https://x.org/a.pdf?x=1')).toBe('pdf')
    expect(formatFromName('notes.txt')).toBeNull()
    expect(formatFromName('noext')).toBeNull()
  })

  it('sniffs the format when the name has none', () => {
    expect(detectFormat('download', enc('%PDF-1.7 ...'))).toBe('pdf')
    const epub = new Uint8Array(80)
    epub.set(enc('PK\x03\x04'), 0)
    epub.set(enc('mimetypeapplication/epub+zip'), 30)
    expect(detectFormat('download', epub)).toBe('epub')
    expect(detectFormat('download', enc('PK\x03\x04' + ' '.repeat(60)))).toBe('cbz')
    const mobi = new Uint8Array(80)
    mobi.set(enc('BOOKMOBI'), 60)
    expect(detectFormat('download', mobi)).toBe('mobi')
    expect(detectFormat('download', enc('<?xml version="1.0"?><FictionBook xmlns="x">'))).toBe('fb2')
    expect(detectFormat('download', enc('hello'))).toBeNull()
  })

  it('checks file contents against the format', () => {
    expect(looksLike('epub', enc('not a book'))).toBe(false)
    expect(looksLike('epub', enc('PK\x03\x04rest'))).toBe(true)
    expect(looksLike('pdf', enc('junk%PDF-1.4'))).toBe(true)
    expect(looksLike('fb2', enc('<FictionBook>'))).toBe(true)
    expect(looksLike('mobi', enc('x'.repeat(80)))).toBe(false)
  })

  it('formats sizes', () => {
    expect(formatSize(500)).toBe('500 B')
    expect(formatSize(2048)).toBe('2 KB')
    expect(formatSize(4.2 * 1024 * 1024)).toBe('4.2 MB')
  })

  it('hashes bytes', async () => {
    expect(await sha256Hex(enc('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('makes a title from a file name', () => {
    expect(titleFromFileName('/x/Great_Expectations.epub')).toBe('Great Expectations')
  })
})
