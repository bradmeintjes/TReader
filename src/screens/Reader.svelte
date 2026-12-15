<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte'
  import Icon from '../components/Icon.svelte'
  import Tracker from '../components/Tracker.svelte'
  import ReadingSheet from '../components/ReadingSheet.svelte'
  import SearchSheet from '../components/SearchSheet.svelte'
  import HighlightToolbar from '../components/HighlightToolbar.svelte'
  import NoteSheet from '../components/NoteSheet.svelte'
  import LookupCard from '../components/LookupCard.svelte'
  import { controls } from '../lib/controls'
  import {
    bookmarks as marksDb,
    highlights as highlightsDb,
    readingDays,
    type BookmarkRecord,
    type HighlightColor,
    type HighlightRecord,
  } from '../lib/db'
  import { toast } from '../lib/toast.svelte'
  import { ReadingClock } from '../lib/stats'
  import { library } from '../lib/library.svelte'
  import { nav } from '../lib/nav.svelte'
  import { setSystemBars } from '../lib/platform'
  import { bookCss, pageColors, reading } from '../lib/reading.svelte'
  import type { Chapter } from '../lib/reader/chapters'
  import { ReaderSession, type Place } from '../lib/reader/session.svelte'
  import { appSettings } from '../lib/settings.svelte'

  let { bookId }: { bookId: string } = $props()

  const session = new ReaderSession()
  let host: HTMLDivElement
  let tracker = $state(false)
  let sheet = $state<'aa' | 'search' | null>(null)
  /** The search sheet's starting query (from the dictionary's "In this book"). */
  let searchFor = $state('')
  /** The selection being looked up in the dictionary. */
  let lookingUp = $state<{ cfi: string; text: string } | null>(null)
  let stopVolume: (() => void) | null = null
  let marks = $state<BookmarkRecord[]>([])
  let book = $derived(library.get(bookId))
  let colors = $derived(pageColors(reading.s, appSettings.theme === 'dark'))
  let marked = $derived(marks.some((m) => m.page === session.page))
  let highlights = $state<HighlightRecord[]>([])
  /** Selected text in the book, while the highlight toolbar shows. */
  let selected = $state<{ cfi: string; text: string; rect: DOMRect } | null>(null)
  /** The highlight whose note sheet is open (a draft until saved). */
  let editing = $state<{ h: HighlightRecord; saved: boolean } | null>(null)
  let selectedColor = $derived(highlights.find((h) => h.cfi === selected?.cfi)?.color)

  // Save the place shortly after each page turn, and right away when the app is hidden.
  let pending: Place | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  function save(place: Place) {
    pending = place
    clearTimeout(timer)
    timer = setTimeout(flush, 400)
  }
  function flush() {
    clearTimeout(timer)
    if (!pending || !pending.cfi) return
    const p = pending
    pending = null
    const where = [p.chapter, `${p.page} of ${p.total}`].filter(Boolean).join(' · ')
    void library.update(bookId, {
      position: p.cfi,
      progress: p.total > 1 ? Math.min(1, p.page / p.total) : p.fraction,
      where,
      openedAt: Date.now(),
    })
  }
  // Reading time for stats: the time between page turns while the book is on screen.
  const clock = new ReadingClock((day, add) => readingDays.add(day, bookId, add))
  const onHidden = () => {
    if (document.visibilityState === 'hidden') {
      flush()
      void clock.stop()
    } else if (!session.loading && !session.error) clock.start(session.page)
  }
  $effect(() => {
    if (!session.loading && !session.error) untrack(() => clock.start(session.page))
  })

  /** Taps: left third goes back a page, the rest goes forward. */
  let selectedAtDown = false
  function onDocClick(e: MouseEvent, doc: Document) {
    if (e.defaultPrevented || (e.target as Element | null)?.closest?.('a[href]')) return
    // A tap that clears a selection (or the highlight toolbar) only does that.
    if (doc.getSelection()?.type === 'Range' || selectedAtDown) {
      selectedAtDown = false
      endSelection()
      return
    }
    const frame = doc.defaultView?.frameElement as HTMLElement | null
    const x = e.clientX + (frame?.getBoundingClientRect().left ?? 0)
    const tapAt = Date.now()
    // foliate-js reports a tap on a highlight just after this handler: that tap opens the
    // note instead of turning the page.
    setTimeout(() => {
      if (session.annotationTapAt >= tapAt) return
      if (x < window.innerWidth / 3) void session.prev()
      else void session.next()
    })
  }

  // The highlight toolbar follows the selection, once it has settled.
  let selTimer: ReturnType<typeof setTimeout> | undefined
  function onSelectionChange() {
    clearTimeout(selTimer)
    selTimer = setTimeout(() => {
      if (editing || lookingUp) return
      selected = session.selection()
    }, 250)
  }

  async function loadHighlights() {
    highlights = await highlightsDb.forBook(bookId)
    session.setHighlights(highlights)
  }

  async function putHighlight(h: HighlightRecord) {
    await highlightsDb.put($state.snapshot(h) as HighlightRecord)
    await loadHighlights()
  }

  function draftFor(sel: { cfi: string; text: string }, color: HighlightColor): HighlightRecord {
    return {
      id: crypto.randomUUID(),
      bookId,
      cfi: sel.cfi,
      text: sel.text,
      color,
      chapter: session.chapterLabel,
      page: session.page,
      createdAt: Date.now(),
    }
  }

  function endSelection() {
    clearTimeout(selTimer)
    selected = null
    session.clearSelection()
  }

  async function highlightSelection(color: HighlightColor) {
    if (!selected) return
    const existing = highlights.find((h) => h.cfi === selected!.cfi)
    const h = existing ? { ...existing, color } : draftFor(selected, color)
    endSelection()
    await putHighlight(h)
  }

  function noteForSelection() {
    if (!selected) return
    const existing = highlights.find((h) => h.cfi === selected!.cfi)
    editing = existing ? { h: existing, saved: true } : { h: draftFor(selected, 'yellow'), saved: false }
    endSelection()
  }

  function lookUpSelection() {
    if (!selected) return
    lookingUp = { cfi: selected.cfi, text: selected.text }
    endSelection()
  }

  async function highlightLookup() {
    if (!lookingUp) return
    const sel = lookingUp
    lookingUp = null
    if (!highlights.some((h) => h.cfi === sel.cfi)) await putHighlight(draftFor(sel, 'yellow'))
  }

  function searchLookup() {
    if (!lookingUp) return
    searchFor = lookingUp.text
    lookingUp = null
    sheet = 'search'
  }

  async function copySelection() {
    if (!selected) return
    const text = selected.text
    endSelection()
    try {
      await navigator.clipboard.writeText(text)
      toast.show('Copied.')
    } catch {
      toast.show("Couldn't copy.")
    }
  }

  async function saveNote(note: string, color: HighlightColor) {
    if (!editing) return
    const h = { ...editing.h, note: note || undefined, color }
    editing = null
    await putHighlight(h)
  }

  async function deleteHighlight() {
    if (!editing) return
    const id = editing.h.id
    editing = null
    await highlightsDb.remove(id)
    await loadHighlights()
  }

  session.onAnnotationTap((cfi) => {
    const h = highlights.find((x) => x.cfi === cfi)
    if (!h || tracker || sheet || lookingUp) return
    endSelection()
    editing = { h, saved: true }
  })

  function onKey(e: KeyboardEvent) {
    if (tracker || sheet || editing || lookingUp) return
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') void session.prev()
    else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') void session.next()
  }

  async function loadMarks() {
    marks = await marksDb.forBook(bookId)
  }

  async function toggleMark() {
    if (marked) {
      for (const m of marks.filter((m) => m.page === session.page)) await marksDb.remove(m.id)
    } else {
      const p = session.place()
      await marksDb.put({
        id: crypto.randomUUID(),
        bookId,
        position: p.cfi,
        label: p.chapter,
        page: p.page,
        excerpt: p.excerpt,
        createdAt: Date.now(),
      })
    }
    await loadMarks()
  }

  async function go(t: { chapter?: Chapter; page?: number; cfi?: string }) {
    if (t.chapter) {
      tracker = false
      await session.goToChapter(t.chapter)
    } else if (t.cfi) {
      tracker = false
      await session.goTo(t.cfi)
    } else if (t.page) {
      await session.goToPage(t.page)
    }
  }

  async function removeMark(m: BookmarkRecord) {
    await marksDb.remove(m.id)
    await loadMarks()
  }

  // Relocation can happen inside an effect (a style change re-lays the page), so reading
  // `selected` here must not make that effect depend on it.
  session.onRelocate((p) => {
    save(p)
    if (!session.loading) clock.activity(p.page)
    untrack(() => {
      if (selected) selected = session.selection()
    })
  })
  /**
   * foliate-js snaps to the nearest page on every touchend, animated. On a tap that runs
   * alongside our own page turn and the two fight (the page flickers, then lands back where
   * it was). So a touch that barely moved never reaches foliate's touchend; swipes still do.
   */
  function guardTaps(win: Window) {
    let x = 0
    let y = 0
    let lastX = 0
    let lastY = 0
    let moved = false
    let multi = false
    const opts = { capture: true, passive: true }
    win.addEventListener('touchstart', (e) => {
      if (e.touches.length > 1) {
        multi = true
        return
      }
      multi = false
      const t = e.changedTouches[0]
      x = lastX = t?.screenX ?? 0
      y = lastY = t?.screenY ?? 0
      moved = false
    }, opts)
    win.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1) multi = true
      const t = e.changedTouches[0]
      if (!t) return
      lastX = t.screenX
      lastY = t.screenY
      if (Math.hypot(lastX - x, lastY - y) > 10) moved = true
    }, opts)
    // Fixed layout: a one-finger sideways move belongs to us (a page turn), not to the
    // browser. Vertical scrolling and pinch zoom are left alone.
    win.addEventListener('touchmove', (e) => {
      if (!session.fixed || multi || e.touches.length > 1) return
      if (Math.abs(lastX - x) > Math.abs(lastY - y)) e.preventDefault()
    }, { capture: true, passive: false })
    win.addEventListener('touchend', (e) => {
      if (e.touches.length > 0) return
      if (!moved) {
        e.stopPropagation()
        return
      }
      // PDFs and comics (fixed layout) have no swipe of their own: a clear sideways swipe
      // turns the page, left for next and right for previous.
      const dx = lastX - x
      const dy = lastY - y
      if (session.fixed && !multi && Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
        void (dx < 0 ? session.next() : session.prev())
      }
    }, opts)
  }

  session.onLoad((doc) => {
    // Swipes are page turns, never overscroll or history gestures.
    doc.documentElement.style.overscrollBehavior = 'none'
    if (doc.defaultView) guardTaps(doc.defaultView)
    doc.addEventListener('pointerdown', () => (selectedAtDown = !!selected))
    doc.addEventListener('click', (e) => onDocClick(e, doc))
    doc.addEventListener('selectionchange', onSelectionChange)
    doc.addEventListener('keydown', onKey)
  })

  onMount(() => {
    if (!book) {
      session.error = 'This book is no longer in your library.'
      session.loading = false
      return
    }
    void library.update(bookId, { openedAt: Date.now() })
    void loadMarks()
    void loadHighlights()
    void session.open(host, $state.snapshot(book) as typeof book)
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('keydown', onKey)
    void controls.setKeepAwake(true)
    void controls.onVolumeKey((dir) => {
      if (tracker || sheet || editing || lookingUp) return
      void (dir === 'next' ? session.next() : session.prev())
    }).then((stop) => (stopVolume = stop))
  })

  onDestroy(() => {
    flush()
    void clock.stop()
    document.removeEventListener('visibilitychange', onHidden)
    window.removeEventListener('keydown', onKey)
    session.destroy()
    void setSystemBars(appSettings.theme)
    stopVolume?.()
    void controls.setVolumeKeys(false)
    void controls.setKeepAwake(false)
    void controls.setBrightness(null)
    void controls.setTextMenu(true)
    clearTimeout(selTimer)
  })

  // Selected book text gets the highlight toolbar, not Android's menu. Sheets with text
  // fields (a note) keep Android's menu for paste.
  $effect(() => {
    void controls.setTextMenu(session.fixed || session.loading || !!editing || !!sheet)
  })

  // Book styles and renderer options follow the reading settings.
  $effect(() => {
    if (session.loading) return
    session.setStyles(bookCss(reading.s, colors))
    // Highlights tint the text on light pages; on dark pages they sit over it, softer.
    session.view?.style.setProperty('--hl-blend', colors.dark ? 'normal' : 'multiply')
    session.view?.style.setProperty('--hl-opacity', colors.dark ? '.3' : '.4')
    session.setRendererAttr('animated', reading.s.animate ? '' : null)
    if (session.fixed) session.setRendererAttr('zoom', reading.s.pdfZoom)
    else {
      session.setRendererAttr('flow', reading.s.mode === 'scroll' ? 'scrolled' : 'paginated')
      session.setRendererAttr('margin', '24px')
      session.setRendererAttr('gap', ['4%', '7%', '11%'][reading.s.margin] ?? '7%')
      session.setRendererAttr('max-inline-size', '720px')
      session.setRendererAttr('max-column-count', '1')
    }
  })

  $effect(() => {
    void setSystemBars(colors.dark ? 'dark' : 'light')
  })

  $effect(() => {
    const b = reading.s.brightness
    void controls.setBrightness(b === null ? null : b / 100)
  })

  $effect(() => {
    void controls.setVolumeKeys(reading.s.volumeKeys)
  })

  // In the browser there is no real brightness, so dim with an overlay.
  let dim = $derived(
    controls.native || reading.s.brightness === null ? 0 : ((100 - reading.s.brightness) / 100) * 0.75,
  )
  let invert = $derived(session.fixed && reading.s.pdfInvert && appSettings.theme === 'dark')
</script>

<div
  class="reader"
  style:--pg-bg={colors.bg}
  style:--pg-text={colors.text}
  style:--pg-muted={colors.muted}
  style:--pg-rule={colors.rule}
  data-testid="reader">
  <div class="bar">
    <button class="back" onclick={() => nav.back()}>
      <Icon name="back" size={18} />Back
    </button>
    <div class="actions">
      <button
        class="icon aa"
        aria-label="Themes and settings"
        onclick={() => (sheet = 'aa')}
        disabled={session.loading || !!session.error}>Aa</button>
      {#if !session.fixed}
        <button
          class="icon"
          aria-label="Search in book"
          onclick={() => (sheet = 'search')}
          disabled={session.loading || !!session.error}>
          <Icon name="search" size={20} stroke={1.8} />
        </button>
      {/if}
      <button
        class="icon"
        aria-label="Bookmark this page"
        aria-pressed={marked}
        onclick={toggleMark}
        disabled={session.loading || !!session.error}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill={marked ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z"></path></svg>
      </button>
    </div>
  </div>

  <div class="page" class:fixed={session.fixed}>
    <div class="host" class:invert bind:this={host}></div>
    {#if session.error}
      <p class="msg">{session.error}</p>
    {:else if session.loading}
      <p class="msg muted-pg">Opening…</p>
    {/if}
  </div>

  <button
    class="foot"
    aria-label="Show page tracker"
    aria-expanded={tracker}
    disabled={session.loading || !!session.error}
    onclick={() => (tracker = !tracker)}>
    <span class="rule"><span style:width="{(session.page / session.total) * 100}%"></span></span>
    <span class="foot-text">
      <span class="foot-ch">{session.chapterLabel}</span>
      <span data-testid="page-of">{session.page} of {session.total}</span>
    </span>
  </button>
</div>

{#if dim > 0}<div class="dim" style:opacity={dim}></div>{/if}

{#if sheet === 'aa'}
  <ReadingSheet pdf={session.fixed} onclose={() => (sheet = null)} />
{:else if sheet === 'search'}
  <SearchSheet
    {session}
    initial={searchFor}
    onclose={() => {
      session.clearSearch()
      searchFor = ''
      sheet = null
    }}
    ongo={(cfi) => {
      sheet = null
      searchFor = ''
      void session.goTo(cfi)
    }} />
{/if}

{#if lookingUp}
  <LookupCard
    word={lookingUp.text}
    onhighlight={highlightLookup}
    onsearch={searchLookup}
    onclose={() => (lookingUp = null)} />
{/if}

{#if selected && !tracker && !sheet && !editing && !lookingUp}
  <HighlightToolbar
    rect={selected.rect}
    current={selectedColor}
    oncolor={highlightSelection}
    onnote={noteForSelection}
    onlookup={lookUpSelection}
    oncopy={copySelection} />
{/if}

{#if editing}
  {#key editing.h.id}
    <NoteSheet
      text={editing.h.text}
      note={editing.h.note}
      color={editing.h.color}
      saved={editing.saved}
      onsave={saveNote}
      ondelete={deleteHighlight}
      onclose={() => (editing = null)} />
  {/key}
{/if}

{#if tracker}
  <Tracker {session} {marks} {highlights} onclose={() => (tracker = false)} ongo={go} onremovemark={removeMark} />
{/if}

<style>
  .reader {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    background: var(--pg-bg);
    color: var(--pg-text);
    padding-top: var(--safe-top);
    padding-bottom: var(--safe-bottom);
  }
  .bar {
    display: flex;
    align-items: center;
    margin: 6px calc(14px + var(--safe-right)) 0 calc(14px + var(--safe-left));
    height: 48px;
    border-bottom: 1px solid var(--pg-rule);
    flex-shrink: 0;
  }
  .back {
    height: 44px;
    padding: 0 8px 0 0;
    border: none;
    background: transparent;
    color: var(--pg-text);
    display: flex;
    align-items: center;
    gap: 2px;
    font-size: 15px;
  }
  .actions {
    margin-left: auto;
    display: flex;
  }
  .icon {
    width: 44px;
    height: 44px;
    border: none;
    background: transparent;
    color: var(--pg-text);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .aa {
    font-family: var(--font-book);
    font-size: 18px;
  }
  .invert {
    filter: invert(1) hue-rotate(180deg);
  }
  .dim {
    position: fixed;
    inset: 0;
    background: #000;
    pointer-events: none;
    z-index: 30;
  }
  .icon:disabled {
    opacity: 0.4;
  }
  .page {
    flex: 1;
    min-height: 0;
    position: relative;
  }
  .host {
    position: absolute;
    inset: 0;
    left: var(--safe-left);
    right: var(--safe-right);
  }
  .msg {
    position: absolute;
    left: 0;
    right: 0;
    top: 40%;
    text-align: center;
    margin: 0;
    font-size: 15px;
  }
  .muted-pg {
    color: var(--pg-muted);
  }
  .foot {
    margin: 0 calc(14px + var(--safe-right)) 0 calc(14px + var(--safe-left));
    height: 40px;
    border: none;
    background: transparent;
    color: var(--pg-muted);
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6px;
    padding: 0;
    flex-shrink: 0;
  }
  .rule {
    width: 100%;
    height: 1px;
    background: var(--pg-rule);
    display: block;
  }
  .rule span {
    display: block;
    height: 1px;
    background: var(--pg-muted);
  }
  .foot-text {
    width: 100%;
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 11px;
  }
  .foot-ch {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
