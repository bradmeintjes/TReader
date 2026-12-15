import type { BookFormat } from './db'
import { formatFromName } from './formats'

export type LinkInfo =
  | { kind: 'magnet'; url: string; title: string; hash: string }
  | { kind: 'http'; url: string; title: string; format: BookFormat | null }

const decode = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '))
  } catch {
    return s
  }
}

/**
 * Work out what a pasted or shared link is. Magnet links need a BitTorrent info hash;
 * http(s) links are direct downloads (format from the path, if it shows one).
 */
export function parseLink(input: string): LinkInfo | null {
  const text = input.trim()
  if (/^magnet:\?/i.test(text)) {
    const params = new URLSearchParams(text.slice(text.indexOf('?') + 1))
    const xt = params.getAll('xt').find((x) => /^urn:btih:/i.test(x))
    if (!xt) return null
    const hash = xt.slice(9)
    if (!/^([0-9a-f]{40}|[a-z2-7]{32})$/i.test(hash)) return null
    const dn = params.get('dn')
    return { kind: 'magnet', url: text, hash: hash.toLowerCase(), title: dn ? dn.trim() : 'Torrent ' + hash.slice(0, 8) }
  }
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  const file = decode(url.pathname.split('/').pop() ?? '')
  const format = formatFromName(file)
  const title = (format ? file.replace(/\.[^.]+$/, '') : file).replace(/[_]+/g, ' ').trim() || url.hostname
  return { kind: 'http', url: url.href, title, format }
}

/** For the Add sheet, which only takes magnet links and links to a supported file. */
export function linkHint(input: string): { ok: boolean; message: string } {
  if (!input.trim()) return { ok: false, message: '' }
  const info = parseLink(input)
  if (info?.kind === 'magnet') return { ok: true, message: 'Magnet link: only the ebooks in it will be downloaded.' }
  if (info?.kind === 'http' && info.format) return { ok: true, message: `Direct download, ${info.format.toUpperCase()} file.` }
  return { ok: false, message: 'Use a magnet link or a link to an EPUB, PDF, MOBI, AZW3, FB2 or CBZ file.' }
}

/** A finished torrent's row: "All 15 books in library" or "12 of 15 in library". */
export function finishedNote(books: number, have: number): string {
  if (books <= 1) return have ? 'In your library' : 'Not in your library'
  if (have >= books) return `All ${books} books in library`
  return `${have} of ${books} in library`
}

/**
 * The Downloads row for a torrent: "Finding peers…" until the metadata arrives, then
 * "5 books · 12%" and "2 of 5 books added · 47%" as books land in the library.
 */
export function torrentNote(books: number | undefined, added: number | undefined, pct: string | null): string {
  if (!books) return 'Finding peers…'
  const count = books === 1 ? '1 book' : `${books} books`
  const head = books > 1 && added ? `${Math.min(added, books)} of ${count} added` : count
  return `${head} · ${pct ?? 'Starting…'}`
}
