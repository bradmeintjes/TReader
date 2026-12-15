<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import Icon from '../components/Icon.svelte'
  import Tracker from '../components/Tracker.svelte'
  import ReadingSheet from '../components/ReadingSheet.svelte'
  import SearchSheet from '../components/SearchSheet.svelte'
  import { controls } from '../lib/controls'
  import { bookmarks as marksDb, type BookmarkRecord } from '../lib/db'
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
  let stopVolume: (() => void) | null = null
  let marks = $state<BookmarkRecord[]>([])
  let book = $derived(library.get(bookId))
  let colors = $derived(pageColors(reading.s, appSettings.theme === 'dark'))
  let marked = $derived(marks.some((m) => m.page === session.page))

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
  const onHidden = () => {
    if (document.visibilityState === 'hidden') flush()
  }

  /** Taps: left third goes back a page, the rest goes forward. */
  function onDocClick(e: MouseEvent, doc: Document) {
    if (e.defaultPrevented || (e.target as Element | null)?.closest?.('a[href]')) return
    if (doc.getSelection()?.type === 'Range') return
    const frame = doc.defaultView?.frameElement as HTMLElement | null
    const x = e.clientX + (frame?.getBoundingClientRect().left ?? 0)
    if (x < window.innerWidth / 3) void session.prev()
    else void session.next()
  }

  function onKey(e: KeyboardEvent) {
    if (tracker || sheet) return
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

  session.onRelocate(save)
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
    doc.addEventListener('click', (e) => onDocClick(e, doc))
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
    void session.open(host, $state.snapshot(book) as typeof book)
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('keydown', onKey)
    void controls.setKeepAwake(true)
    void controls.onVolumeKey((dir) => {
      if (tracker || sheet) return
      void (dir === 'next' ? session.next() : session.prev())
    }).then((stop) => (stopVolume = stop))
  })

  onDestroy(() => {
    flush()
    document.removeEventListener('visibilitychange', onHidden)
    window.removeEventListener('keydown', onKey)
    session.destroy()
    void setSystemBars(appSettings.theme)
    stopVolume?.()
    void controls.setVolumeKeys(false)
    void controls.setKeepAwake(false)
    void controls.setBrightness(null)
  })

  // Book styles and renderer options follow the reading settings.
  $effect(() => {
    if (session.loading) return
    session.setStyles(bookCss(reading.s, colors))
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
    onclose={() => {
      session.clearSearch()
      sheet = null
    }}
    ongo={(cfi) => {
      sheet = null
      void session.goTo(cfi)
    }} />
{/if}

{#if tracker}
  <Tracker {session} {marks} onclose={() => (tracker = false)} ongo={go} onremovemark={removeMark} />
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
