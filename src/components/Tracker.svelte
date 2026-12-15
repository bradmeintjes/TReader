<script lang="ts">
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import Icon from './Icon.svelte'
  import type { BookmarkRecord, HighlightRecord } from '../lib/db'
  import {
    COLOR_STYLE,
    HIGHLIGHT_COLORS,
    filterHighlights,
    highlightWhere,
    inReadingOrder,
    type HighlightFilter,
  } from '../lib/reader/highlights'
  import { nav } from '../lib/nav.svelte'
  import { chapterAt, pagesLeftLabel, type Chapter } from '../lib/reader/chapters'
  import type { ReaderSession } from '../lib/reader/session.svelte'

  let {
    session,
    marks,
    highlights = [],
    onclose,
    ongo,
    onremovemark,
  }: {
    session: ReaderSession
    marks: BookmarkRecord[]
    highlights?: HighlightRecord[]
    onclose: () => void
    ongo: (target: { chapter?: Chapter; page?: number; cfi?: string }) => void
    onremovemark: (m: BookmarkRecord) => void
  } = $props()

  type ListName = 'contents' | 'bookmarks' | 'highlights'
  let list = $state<ListName | null>(null)
  let filter = $state<HighlightFilter>('all')
  let ordered = $derived(inReadingOrder(highlights))
  let shown = $derived(filterHighlights(ordered, filter))
  let withNotes = $derived(filterHighlights(highlights, 'notes').length)
  // While dragging, show where the slider would land.
  let drag = $state<number | null>(null)
  let page = $derived(drag ?? session.page)
  let chapter = $derived(chapterAt(session.chapters, page))
  let total = $derived(session.total)
  let listEl = $state<HTMLElement | null>(null)

  onMount(() => nav.pushOverlay(() => onclose()))

  $effect(() => {
    // Scroll the current chapter into view when Contents opens.
    if (list === 'contents' && listEl) listEl.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center' })
  })

  const pct = (n: number) => (total > 1 ? ((n - 1) / (total - 1)) * 100 : 0)
  const when = (t: number) => {
    const days = Math.floor((Date.now() - t) / 86_400_000)
    if (days <= 0) return 'Today'
    if (days === 1) return 'Yesterday'
    if (days < 7) return `${days} days ago`
    return new Date(t).toLocaleDateString(undefined, { dateStyle: 'medium' })
  }
  const toggle = (which: ListName) => (list = list === which ? null : which)
</script>

<button class="outside" aria-label="Close page tracker" onclick={onclose}></button>
<div class="card" role="dialog" aria-label="Page tracker" transition:fade={{ duration: 120 }}>
  {#if list}
    <div class="list" bind:this={listEl}>
      {#if list === 'contents'}
        {#each session.chapters as c (c.href + c.start)}
          {@const on = c === session.currentChapter}
          <button class="toc" aria-current={on} style:padding-left="{10 + c.depth * 16}px" onclick={() => ongo({ chapter: c })}>
            <span class="mark" class:on></span>
            <span class="toc-title" class:on>{c.label}</span>
            <span class="muted small">{c.start}</span>
          </button>
        {:else}
          <p class="hint">This book has no table of contents.</p>
        {/each}
      {:else if list === 'highlights'}
        <div class="filters" role="group" aria-label="Show highlights">
          <button class="chip" aria-pressed={filter === 'all'} onclick={() => (filter = 'all')}>All {highlights.length}</button>
          <button class="chip" aria-pressed={filter === 'notes'} onclick={() => (filter = 'notes')}>With notes {withNotes}</button>
          {#each HIGHLIGHT_COLORS as c (c)}
            <button
              class="chip dot"
              aria-label={COLOR_STYLE[c].name}
              aria-pressed={filter === c}
              onclick={() => (filter = filter === c ? 'all' : c)}>
              <span style:background={COLOR_STYLE[c].ink}></span>
            </button>
          {/each}
        </div>
        {#each shown as h (h.id)}
          <button class="hl" data-testid="highlight-row" style:--hl={COLOR_STYLE[h.color].ink} onclick={() => ongo({ cfi: h.cfi })}>
            <span class="where">{highlightWhere(h)}</span>
            <span class="excerpt">{h.text}</span>
            {#if h.note?.trim()}<span class="hl-note"><Icon name="note" size={14} stroke={1.8} />{h.note}</span>{/if}
            <span class="muted small">{when(h.createdAt)}</span>
          </button>
        {:else}
          <p class="hint">
            {highlights.length ? 'No highlights match.' : 'Press and hold a word, then pick a colour to highlight.'}
          </p>
        {/each}
      {:else}
        {#each marks as m (m.id)}
          <div class="bm">
            <button class="bm-go" onclick={() => ongo({ cfi: m.position })}>
              <span class="where">{[m.label, m.page ? `page ${m.page}` : ''].filter(Boolean).join(' · ')}</span>
              {#if m.excerpt}<span class="excerpt">{m.excerpt}</span>{/if}
              <span class="muted small">{when(m.createdAt)}</span>
            </button>
            <button class="bm-x" aria-label="Remove bookmark" onclick={() => onremovemark(m)}>
              <Icon name="close" size={16} />
            </button>
          </div>
        {/each}
        <p class="hint">Tap the bookmark icon at the top of a page to add one.</p>
      {/if}
    </div>
  {/if}
  <div class="spacer"></div>
  <div class="head">
    <span class="chapter">{chapter?.label ?? session.chapterLabel}</span>
    <span class="muted small">{drag !== null ? `${drag} of ${total}` : pagesLeftLabel(chapter, page)}</span>
  </div>
  <div class="slider">
    <span class="track"></span>
    {#if chapter}
      <span class="chseg" style:left="{pct(chapter.start)}%" style:width="{Math.max(1, pct(chapter.end) - pct(chapter.start))}%"></span>
    {/if}
    <span class="thumb" style:left="{pct(page)}%"></span>
    <label>
      <span class="sr-only">Drag to change page</span>
      <input
        type="range"
        min="1"
        max={total}
        step="1"
        value={session.page}
        oninput={(e) => (drag = +e.currentTarget.value)}
        onchange={(e) => {
          const p = +e.currentTarget.value
          drag = null
          ongo({ page: p })
        }} />
    </label>
  </div>
  <div class="tabs">
    <button aria-pressed={list === 'contents'} onclick={() => toggle('contents')}>
      <Icon name="list" size={16} /> Contents
    </button>
    <button aria-pressed={list === 'bookmarks'} onclick={() => toggle('bookmarks')}>
      <Icon name="bookmark" size={16} /> Bookmarks
    </button>
    {#if !session.fixed}
      <button aria-pressed={list === 'highlights'} onclick={() => toggle('highlights')}>
        <Icon name="highlight" size={16} /> Highlights
      </button>
    {/if}
  </div>
</div>

<style>
  .outside {
    position: fixed;
    inset: 0;
    border: none;
    background: transparent;
    padding: 0;
    z-index: 20;
  }
  .card {
    position: fixed;
    left: calc(12px + var(--safe-left));
    right: calc(12px + var(--safe-right));
    bottom: calc(52px + var(--safe-bottom));
    z-index: 21;
    border-radius: 16px;
    background: var(--ui-surface);
    color: var(--ui-text);
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.2);
    padding: 8px 18px 6px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-width: 560px;
    margin: 0 auto;
  }
  .list {
    max-height: min(420px, 55vh);
    overflow-y: auto;
    margin: 0 -10px 6px;
    padding: 4px 0 8px;
    border-bottom: 1px solid var(--ui-line);
  }
  .toc {
    width: 100%;
    min-height: 46px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 10px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: var(--ui-text);
    text-align: left;
  }
  .toc[aria-current='true'] {
    background: var(--ui-chip);
  }
  .mark {
    width: 3px;
    height: 20px;
    border-radius: 2px;
    flex-shrink: 0;
  }
  .mark.on {
    background: var(--ui-accent);
  }
  .toc-title {
    flex: 1;
    font-size: 15px;
  }
  .toc-title.on {
    font-weight: 700;
  }
  .small {
    font-size: 12px;
  }
  .toc .small {
    font-size: 13px;
  }
  .bm {
    display: flex;
    align-items: flex-start;
    gap: 4px;
    padding: 12px 4px 12px 10px;
    border-bottom: 1px solid var(--ui-line);
  }
  .bm-go {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--ui-text);
    text-align: left;
  }
  .where {
    font-size: 12px;
    font-weight: 600;
    color: var(--ui-accent);
  }
  .excerpt {
    font-family: var(--font-book);
    font-size: 14px;
    line-height: 1.45;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .filters {
    display: flex;
    gap: 6px;
    padding: 2px 10px 8px;
    overflow-x: auto;
  }
  .chip {
    height: 30px;
    padding: 0 12px;
    border: none;
    border-radius: 15px;
    background: var(--ui-chip);
    color: var(--ui-text);
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .chip[aria-pressed='true'] {
    background: var(--ui-accent);
    color: var(--ui-accent-text);
  }
  .chip.dot {
    width: 38px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .chip.dot span {
    width: 12px;
    height: 12px;
    border-radius: 6px;
  }
  .hl {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 10px 12px 14px;
    margin-left: 0;
    border: none;
    border-bottom: 1px solid var(--ui-line);
    border-left: 3px solid var(--hl);
    background: transparent;
    color: var(--ui-text);
    text-align: left;
  }
  .hl .excerpt {
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }
  .hl-note {
    display: flex;
    gap: 6px;
    align-items: flex-start;
    font-size: 13px;
    color: var(--ui-muted);
  }
  .hl-note :global(svg) {
    flex-shrink: 0;
    margin-top: 1px;
  }
  .bm-x {
    width: 36px;
    height: 36px;
    border: none;
    background: transparent;
    color: var(--ui-muted);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .hint {
    margin: 0;
    padding: 14px 10px;
    font-size: 12px;
    color: var(--ui-muted);
  }
  .spacer {
    height: 6px;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
  }
  .chapter {
    font-size: 14px;
    font-weight: 600;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .head .small {
    flex-shrink: 0;
  }
  .slider {
    position: relative;
    height: 32px;
  }
  .track,
  .chseg {
    position: absolute;
    top: 14px;
    height: 4px;
    border-radius: 2px;
  }
  .track {
    left: 0;
    right: 0;
    background: var(--ui-line);
  }
  .chseg {
    background: var(--ui-accent);
    opacity: 0.45;
  }
  .thumb {
    position: absolute;
    top: 9px;
    width: 14px;
    height: 14px;
    margin-left: -7px;
    border-radius: 7px;
    background: var(--ui-accent);
    box-shadow: 0 0 0 3px var(--ui-surface);
    pointer-events: none;
  }
  .slider label {
    position: absolute;
    inset: 0;
  }
  .slider input {
    width: 100%;
    height: 32px;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .tabs {
    display: flex;
    gap: 6px;
    margin: 0 -8px;
    border-top: 1px solid var(--ui-line);
    padding-top: 4px;
  }
  .tabs button {
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    height: 40px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: var(--ui-text);
    font-size: 14px;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }
  .tabs button[aria-pressed='true'] {
    background: var(--ui-chip);
    color: var(--ui-accent);
  }
</style>
