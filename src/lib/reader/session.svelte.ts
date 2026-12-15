// Drives a foliate-js <foliate-view> for one open book.
import { untrack } from 'svelte'
import { foliateUrl } from '../bookmeta'
import { linkPrompt } from '../links-prompt.svelte'
import type { BookRecord, HighlightRecord } from '../db'
import { drawHighlight } from './highlights'
import { bookFiles } from '../files'
import {
  buildChapters,
  chapterAt,
  flattenToc,
  sectionStarts,
  type Chapter,
  type TocEntry,
} from './chapters'

interface Relocate {
  fraction?: number
  section?: { current: number; total: number }
  location?: { current: number; next: number; total: number }
  tocItem?: { label?: string; href?: string } | null
  cfi?: string
  range?: Range | null
}

interface FoliateSection {
  id: string | number
  size?: number
  linear?: string
}

interface FoliateBook {
  sections: FoliateSection[]
  toc?: { label?: string; href?: string; subitems?: unknown[] }[]
  splitTOCHref?: (href: string) => Promise<[string | number, unknown] | null> | [string | number, unknown] | null
  resolveHref?: (href: string) => Promise<{ index: number }> | { index: number }
  dir?: string
}

export interface FoliateView extends HTMLElement {
  book: FoliateBook
  isFixedLayout: boolean
  renderer: HTMLElement & {
    setStyles?: (css: string) => void
    next: () => Promise<void>
    prev: () => Promise<void>
    goTo?: (target: { index: number; anchor?: number }) => Promise<void>
    getContents?: () => { index: number; doc?: Document }[]
    /** Paginated renderer only: current screen page and page count, padding pages included. */
    page?: number
    pages?: number
    scrolled?: boolean
  }
  open(file: File): Promise<void>
  init(opts: { lastLocation?: string; showTextStart?: boolean }): Promise<void>
  goTo(target: string | number): Promise<unknown>
  goToFraction(f: number): Promise<void>
  goLeft(): Promise<void>
  goRight(): Promise<void>
  next(): Promise<void>
  prev(): Promise<void>
  close(): void
  addAnnotation(a: { value: string; [k: string]: unknown }, remove?: boolean): Promise<unknown>
  deleteAnnotation(a: { value: string }): Promise<unknown>
  getCFI(index: number, range: Range): string
  search(opts: { query: string }): AsyncGenerator<unknown>
  clearSearch(): void
}

export interface SearchHit {
  cfi: string
  chapter: string
  pre: string
  match: string
  post: string
}

export interface Place {
  cfi: string
  fraction: number
  page: number
  total: number
  chapter: string
  excerpt: string
}

export class ReaderSession {
  loading = $state(true)
  error = $state<string | null>(null)
  page = $state(1)
  total = $state(1)
  fraction = $state(0)
  chapterLabel = $state('')
  chapters = $state<Chapter[]>([])
  fixed = $state(false)
  cfi = $state('')

  view: FoliateView | null = null
  /** When a highlight was last tapped, so the same tap doesn't also turn the page. */
  annotationTapAt = 0
  private starts: number[] = []
  private range: Range | null = null
  private listeners: Array<(p: Place) => void> = []
  private loadListeners: Array<(doc: Document) => void> = []
  private annotationListeners: Array<(cfi: string) => void> = []
  /** Highlights drawn over the book, by CFI. */
  private marks = new Map<string, HighlightRecord>()

  onRelocate(fn: (p: Place) => void) {
    this.listeners.push(fn)
  }

  onLoad(fn: (doc: Document) => void) {
    this.loadListeners.push(fn)
  }

  /** A tap on a highlight. */
  onAnnotationTap(fn: (cfi: string) => void) {
    this.annotationListeners.push(fn)
  }

  /** Draw exactly these highlights (adds, recolours and removes as needed). */
  setHighlights(list: HighlightRecord[]) {
    const next = new Map(list.map((h) => [h.cfi, h]))
    const view = this.view
    for (const cfi of this.marks.keys()) {
      if (!next.has(cfi)) void view?.deleteAnnotation({ value: cfi }).catch(() => {})
    }
    const changed = list.filter((h) => {
      const was = this.marks.get(h.cfi)
      return !was || was.color !== h.color || !!was.note?.trim() !== !!h.note?.trim()
    })
    this.marks = next
    if (view?.book) for (const h of changed) this.annotate(h)
  }

  private annotate(h: HighlightRecord) {
    void this.view
      ?.addAnnotation({ value: h.cfi, color: h.color, note: !!h.note?.trim() })
      .catch((e) => console.warn('highlight not drawn', e))
  }

  /** The text selected in the book right now, with its CFI and where it is on screen. */
  selection(): { cfi: string; text: string; rect: DOMRect } | null {
    const view = this.view
    if (!view || this.fixed) return null
    for (const c of view.renderer.getContents?.() ?? []) {
      const doc = c.doc
      const sel = doc?.getSelection()
      if (!doc || !sel || sel.type !== 'Range' || !sel.rangeCount) continue
      const range = sel.getRangeAt(0)
      const text = range.toString().replace(/\s+/g, ' ').trim()
      if (!text) continue
      const r = range.getBoundingClientRect()
      const frame = doc.defaultView?.frameElement?.getBoundingClientRect()
      const rect = new DOMRect(r.left + (frame?.left ?? 0), r.top + (frame?.top ?? 0), r.width, r.height)
      try {
        return { cfi: view.getCFI(c.index, range), text, rect }
      } catch {
        return null
      }
    }
    return null
  }

  clearSelection() {
    for (const c of this.view?.renderer.getContents?.() ?? []) c.doc?.getSelection()?.removeAllRanges()
  }

  async open(container: HTMLElement, book: BookRecord) {
    try {
      await import(/* @vite-ignore */ foliateUrl('view.js'))
      const bytes = await bookFiles.read(book.file)
      const file = new File([bytes as Uint8Array<ArrayBuffer>], `book.${book.format}`)
      const view = document.createElement('foliate-view') as FoliateView
      view.style.display = 'block'
      view.style.width = '100%'
      view.style.height = '100%'
      container.append(view)
      this.view = view
      view.addEventListener('relocate', (e) => this.handleRelocate((e as CustomEvent<Relocate>).detail))
      // Links out of the book ask first (foliate-js would open them straight away).
      view.addEventListener('external-link', (e) => {
        e.preventDefault()
        const { href_ } = (e as CustomEvent<{ href_: string }>).detail
        linkPrompt.ask(href_)
      })
      view.addEventListener('load', (e) => {
        const { doc } = (e as CustomEvent<{ doc: Document }>).detail
        for (const fn of this.loadListeners) fn(doc)
      })
      view.addEventListener('draw-annotation', (e) => {
        const { draw, annotation } = (e as CustomEvent).detail
        draw(drawHighlight, { color: annotation.color, note: annotation.note })
      })
      view.addEventListener('show-annotation', (e) => {
        const { value } = (e as CustomEvent<{ value: string }>).detail
        this.annotationTapAt = Date.now()
        for (const fn of this.annotationListeners) fn(value)
      })
      // Each chapter gets its own overlay as it loads: draw its highlights.
      view.addEventListener('create-overlay', () => {
        for (const h of this.marks.values()) this.annotate(h)
      })
      await view.open(file)
      this.fixed = view.isFixedLayout
      await this.buildChapters(view.book)
      await view.init({ lastLocation: book.position, showTextStart: !book.position && !this.fixed })
      this.loading = false
    } catch (e) {
      console.error('open failed', e)
      this.error = "Can't open this book."
      this.loading = false
    }
  }

  private async buildChapters(book: FoliateBook) {
    const { starts, total } = sectionStarts(book.sections, this.fixed)
    this.starts = starts
    this.total = total
    const ids = book.sections.map((s) => s.id)
    const entries: TocEntry[] = []
    for (const e of flattenToc(book.toc as never)) {
      let index = -1
      try {
        if (book.splitTOCHref) {
          const split = await book.splitTOCHref(e.href)
          if (split) index = ids.indexOf(split[0])
        } else if (book.resolveHref) {
          index = (await book.resolveHref(e.href)).index
        }
      } catch {
        // Unresolvable entry.
      }
      entries.push({ ...e, index })
    }
    this.chapters = buildChapters(entries, starts, total)
  }

  private handleRelocate(d: Relocate) {
    // A relocation can run inside an effect (style changes re-lay the page): don't let that
    // effect come to depend on the place it is writing.
    untrack(() => this.relocated(d))
  }

  private relocated(d: Relocate) {
    this.range = d.range ?? null
    this.fraction = d.fraction ?? 0
    this.cfi = d.cfi ?? ''
    if (this.fixed && d.section) {
      this.page = d.section.current + 1
      this.total = d.section.total
    } else if (d.location) {
      this.total = Math.max(1, d.location.total)
      this.page = Math.min(this.total, d.location.current + 1)
    }
    this.chapterLabel = d.tocItem?.label?.trim() || chapterAt(this.chapters, this.page)?.label || ''
    const place = this.place()
    for (const fn of this.listeners) fn(place)
  }

  place(): Place {
    return {
      cfi: this.cfi,
      fraction: this.fraction,
      page: this.page,
      total: this.total,
      chapter: this.chapterLabel,
      excerpt: this.excerpt(),
    }
  }

  excerpt(max = 180): string {
    const text = (this.range?.toString() ?? '').replace(/\s+/g, ' ').trim()
    return text.length > max ? text.slice(0, max).replace(/\s\S*$/, '') + '…' : text
  }

  get currentChapter(): Chapter | undefined {
    return chapterAt(this.chapters, this.page)
  }

  setStyles(css: string) {
    this.view?.renderer?.setStyles?.(css)
  }

  setRendererAttr(name: string, value: string | null) {
    const r = this.view?.renderer
    if (!r) return
    if (value === null) r.removeAttribute(name)
    else r.setAttribute(name, value)
  }

  next() {
    return this.turn(1)
  }

  prev() {
    return this.turn(-1)
  }

  private turning = false

  /**
   * Page turns. Inside a chapter foliate-js slides the page. At a chapter edge it would slide
   * into a blank padding page, drop the old chapter and pop the new one in half-placed, which
   * looks like flicker. There we fade out instead, load the next chapter at its first page (or
   * the previous one at its last page) while hidden, and fade back in.
   */
  private async turn(dir: 1 | -1) {
    const view = this.view
    if (!view || this.turning) return
    const target = this.chapterEdgeTarget(dir)
    if (target === null) return dir === 1 ? view.next() : view.prev()
    const r = view.renderer
    const animated = r.hasAttribute('animated')
    this.turning = true
    try {
      await fade(view, 1, 0, animated ? 110 : 0)
      await r.goTo!({ index: target, anchor: dir === 1 ? 0 : 1 })
      await nextFrames(2)
      await fade(view, 0, 1, animated ? 150 : 0)
    } finally {
      view.style.opacity = ''
      this.turning = false
    }
  }

  /** The section to move to when this turn crosses a chapter edge, else null. */
  private chapterEdgeTarget(dir: 1 | -1): number | null {
    const view = this.view
    const r = view?.renderer
    if (!view || !r || this.fixed || r.scrolled || !r.goTo || r.page == null || r.pages == null) return null
    const atEdge = dir === 1 ? r.page >= r.pages - 2 : r.page <= 1
    if (!atEdge) return null
    const current = r.getContents?.()[0]?.index
    if (current == null) return null
    const sections = view.book.sections
    for (let i = current + dir; i >= 0 && i < sections.length; i += dir) {
      if (sections[i].linear !== 'no') return i
    }
    return null
  }

  async goToPage(page: number) {
    if (!this.view) return
    const p = Math.max(1, Math.min(this.total, Math.round(page)))
    if (this.fixed) await this.view.goTo(p - 1)
    else await this.view.goToFraction((p - 1) / this.total)
  }

  async goTo(target: string) {
    await this.view?.goTo(target)
  }

  async goToChapter(c: Chapter) {
    if (!this.view) return
    if (this.fixed) await this.view.goTo(c.index)
    else await this.view.goTo(c.href)
  }

  private searchRun = 0

  /** Search the whole book, reporting hits as they are found. Returns false if superseded. */
  async search(query: string, onHits: (hits: SearchHit[]) => void, max = 200): Promise<boolean> {
    const run = ++this.searchRun
    this.view?.clearSearch()
    if (!this.view || !query.trim()) return true
    let count = 0
    for await (const r of this.view.search({ query })) {
      if (run !== this.searchRun) return false
      if (r === 'done') break
      const res = r as { label?: string; subitems?: { cfi: string; excerpt: { pre: string; match: string; post: string } }[] }
      if (!res.subitems) continue
      const hits = res.subitems.map((x) => ({ cfi: x.cfi, chapter: res.label ?? '', ...x.excerpt }))
      count += hits.length
      onHits(hits)
      if (count >= max) break
    }
    return run === this.searchRun
  }

  clearSearch() {
    this.searchRun++
    this.view?.clearSearch()
  }

  destroy() {
    this.view?.close()
    this.view?.remove()
    this.view = null
  }
}

function nextFrames(n: number): Promise<void> {
  return new Promise((resolve) => {
    const step = () => (--n <= 0 ? resolve() : requestAnimationFrame(step))
    requestAnimationFrame(step)
  })
}

async function fade(el: HTMLElement, from: number, to: number, ms: number) {
  if (ms > 0 && el.animate) {
    await el.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: 'ease-out' }).finished.catch(() => {})
  }
  el.style.opacity = String(to)
}
