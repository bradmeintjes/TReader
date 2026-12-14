import type { BookFormat } from './db'

export const FORMATS: BookFormat[] = ['epub', 'pdf', 'mobi', 'azw3', 'fb2', 'cbz']

export function formatFromName(name: string): BookFormat | null {
  const path = name.split(/[?#]/)[0]
  const dot = path.lastIndexOf('.')
  if (dot < 0) return null
  const ext = path.slice(dot + 1).toLowerCase() as BookFormat
  return FORMATS.includes(ext) ? ext : null
}

const ascii = (bytes: Uint8Array, from: number, len: number) =>
  String.fromCharCode(...bytes.subarray(from, from + len))

/** Format from the file name, falling back to the file's first bytes. */
export function detectFormat(name: string, bytes: Uint8Array): BookFormat | null {
  const byName = formatFromName(name)
  if (byName) return byName
  if (ascii(bytes, 0, 5) === '%PDF-') return 'pdf'
  if (ascii(bytes, 0, 4) === 'PK\x03\x04') {
    // EPUBs start with an uncompressed "mimetype" entry.
    return ascii(bytes, 30, 28) === 'mimetypeapplication/epub+zip' ? 'epub' : 'cbz'
  }
  if (ascii(bytes, 60, 8) === 'BOOKMOBI') return 'mobi'
  const head = new TextDecoder().decode(bytes.subarray(0, 512))
  if (/<FictionBook[\s>]/.test(head)) return 'fb2'
  return null
}

/** Whether the bytes plausibly are a file of this format (stops renamed junk). */
export function looksLike(format: BookFormat, bytes: Uint8Array): boolean {
  switch (format) {
    case 'epub':
    case 'cbz':
      return ascii(bytes, 0, 4) === 'PK\x03\x04'
    case 'pdf':
      return new TextDecoder().decode(bytes.subarray(0, 1024)).includes('%PDF-')
    case 'mobi':
    case 'azw3':
      return ascii(bytes, 60, 8) === 'BOOKMOBI'
    case 'fb2':
      return /<FictionBook[\s>]/.test(new TextDecoder().decode(bytes.subarray(0, 4096)))
  }
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>)
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** "Pride and Prejudice.epub" -> "Pride and Prejudice" */
export function titleFromFileName(name: string): string {
  const base = name.split('/').pop() ?? name
  return base.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || 'Untitled'
}
