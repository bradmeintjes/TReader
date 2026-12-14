// Fixed page numbers and chapter ranges. Reflowable books use pages of 1,500 bytes of
// section text (the same unit as foliate-js's locations); PDFs use their real pages.

export const PAGE_SIZE = 1500

export interface TocEntry {
  label: string
  href: string
  depth: number
  /** Spine index the entry points into, or -1 if it can't be resolved. */
  index: number
}

export interface Chapter extends TocEntry {
  /** 1-based first page. */
  start: number
  /** 1-based last page (inclusive). */
  end: number
}

export interface SectionLike {
  size?: number
  linear?: string
}

/** Page (1-based) where each spine section starts, plus the total page count. */
export function sectionStarts(sections: SectionLike[], fixed: boolean): { starts: number[]; total: number } {
  if (fixed) return { starts: sections.map((_, i) => i + 1), total: sections.length }
  const sizes = sections.map((s) => (s.linear !== 'no' && (s.size ?? 0) > 0 ? s.size! : 0))
  const total = Math.max(1, Math.ceil(sizes.reduce((a, b) => a + b, 0) / PAGE_SIZE))
  let before = 0
  const starts = sizes.map((size) => {
    const page = Math.min(total, Math.floor(before / PAGE_SIZE) + 1)
    before += size
    return page
  })
  return { starts, total }
}

/** Turn resolved TOC entries into chapters with page ranges, in reading order. */
export function buildChapters(entries: TocEntry[], starts: number[], total: number): Chapter[] {
  const withStart = entries
    .filter((e) => e.index >= 0 && e.index < starts.length)
    .map((e) => ({ ...e, start: starts[e.index] }))
  return withStart.map((e, i) => {
    // A chapter runs until the next entry that starts later (nested entries may share a page).
    const next = withStart.slice(i + 1).find((n) => n.start > e.start)
    return { ...e, end: next ? next.start - 1 : total }
  })
}

/** The chapter containing a page: the last entry starting at or before it. */
export function chapterAt(chapters: Chapter[], page: number): Chapter | undefined {
  let found: Chapter | undefined
  for (const c of chapters) if (c.start <= page) found = c
  return found
}

export function pagesLeftLabel(chapter: Chapter | undefined, page: number): string {
  if (!chapter) return ''
  const left = chapter.end - page
  if (left <= 0) return 'Last page in chapter'
  return left === 1 ? '1 page left in chapter' : `${left} pages left in chapter`
}

interface RawTocItem {
  label?: string
  href?: string
  subitems?: RawTocItem[]
}

/** Flatten foliate's nested TOC, keeping depth. */
export function flattenToc(toc: RawTocItem[] | undefined, depth = 0): Omit<TocEntry, 'index'>[] {
  const out: Omit<TocEntry, 'index'>[] = []
  for (const item of toc ?? []) {
    if (item.href) out.push({ label: (item.label ?? '').trim() || 'Untitled', href: item.href, depth })
    out.push(...flattenToc(item.subitems, depth + 1))
  }
  return out
}
