// How the library shelf is ordered and grouped: sort orders, series stacks, hidden finished books.
import type { BookRecord } from './db'

export type SortKey = 'recent' | 'added' | 'title' | 'author' | 'progress'
export const SORT_KEYS: SortKey[] = ['recent', 'added', 'title', 'author', 'progress']
/** Rows in the Sort sheet. */
export const SORT_LABELS: Record<SortKey, string> = {
  recent: 'Recently read',
  added: 'Recently added',
  title: 'Title',
  author: 'Author',
  progress: 'Progress',
}
/** The Sort button's short label. */
export const SORT_SHORT: Record<SortKey, string> = {
  recent: 'Recent',
  added: 'Added',
  title: 'Title',
  author: 'Author',
  progress: 'Progress',
}

export type ShelfItem = { kind: 'book'; book: BookRecord } | { kind: 'series'; name: string; books: BookRecord[] }

const text = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })
/** Titles sort without a leading article. */
const sortTitle = (t: string) => t.replace(/^(the|a|an)\s+/i, '')
/** Authors sort by surname: "Jane Austen" -> "Austen Jane". */
const sortAuthor = (a: string) => {
  const first = a.split(/,| and /)[0].trim()
  const parts = first.split(/\s+/)
  return parts.length > 1 ? `${parts[parts.length - 1]} ${parts.slice(0, -1).join(' ')}` : first
}
export const progressOf = (b: BookRecord) => (b.finished ? 1 : b.progress)

export function sortBooks(books: BookRecord[], key: SortKey): BookRecord[] {
  const by: Record<SortKey, (a: BookRecord, b: BookRecord) => number> = {
    recent: (a, b) => (b.openedAt ?? b.addedAt) - (a.openedAt ?? a.addedAt),
    added: (a, b) => b.addedAt - a.addedAt,
    title: (a, b) => text.compare(sortTitle(a.title), sortTitle(b.title)),
    author: (a, b) => text.compare(sortAuthor(a.author), sortAuthor(b.author)) || text.compare(a.title, b.title),
    progress: (a, b) => progressOf(b) - progressOf(a),
  }
  return [...books].sort(by[key])
}

/** A series' books in reading order: by number, then title. */
export function inSeriesOrder(books: BookRecord[]): BookRecord[] {
  return [...books].sort(
    (a, b) => (a.seriesIndex ?? Infinity) - (b.seriesIndex ?? Infinity) || text.compare(a.title, b.title),
  )
}

/**
 * The shelf: books in the chosen order, and (when grouping) each series with two or more
 * books as one stack, placed where its first book would be.
 */
export function shelfItems(books: BookRecord[], key: SortKey, group: boolean): ShelfItem[] {
  const sorted = sortBooks(books, key)
  if (!group) return sorted.map((book) => ({ kind: 'book', book }))
  const counts = new Map<string, BookRecord[]>()
  for (const b of sorted) if (b.series) counts.set(b.series, [...(counts.get(b.series) ?? []), b])
  const out: ShelfItem[] = []
  const placed = new Set<string>()
  for (const book of sorted) {
    const members = book.series ? counts.get(book.series)! : []
    if (members.length < 2) out.push({ kind: 'book', book })
    else if (!placed.has(book.series!)) {
      placed.add(book.series!)
      out.push({ kind: 'series', name: book.series!, books: inSeriesOrder(members) })
    }
  }
  return out
}

/** The book to read next in a series: the one in progress, else the first not finished. */
export function upNext(books: BookRecord[]): BookRecord | undefined {
  const ordered = inSeriesOrder(books)
  return ordered.find((b) => !b.finished && b.progress > 0) ?? ordered.find((b) => !b.finished)
}

/** "Arthur Conan Doyle · 3 books · 1 finished" */
export function seriesLine(books: BookRecord[]): string {
  const authors = [...new Set(books.map((b) => b.author).filter(Boolean))]
  const finished = books.filter((b) => b.finished).length
  return [
    authors.length === 1 ? authors[0] : authors.length ? 'Various authors' : '',
    books.length === 1 ? '1 book' : `${books.length} books`,
    finished ? `${finished} finished` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** "Finished", "40%" or "Not started" */
export function bookStatus(b: BookRecord): string {
  if (b.finished) return 'Finished'
  if (b.progress > 0) return `${Math.max(1, Math.round(b.progress * 100))}%`
  return 'Not started'
}
