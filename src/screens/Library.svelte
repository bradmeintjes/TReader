<script lang="ts">
  import BookCard from '../components/BookCard.svelte'
  import BookMenu from '../components/BookMenu.svelte'
  import Cover from '../components/Cover.svelte'
  import Icon from '../components/Icon.svelte'
  import SeriesCard from '../components/SeriesCard.svelte'
  import SortSheet from '../components/SortSheet.svelte'
  import type { BookFormat, BookRecord } from '../lib/db'
  import AddSheet from '../components/AddSheet.svelte'
  import { downloads } from '../lib/downloads.svelte'
  import { library } from '../lib/library.svelte'
  import { nav } from '../lib/nav.svelte'
  import { chooseFiles } from '../lib/picker'
  import { appSettings } from '../lib/settings.svelte'
  import { SORT_SHORT, shelfItems } from '../lib/shelf'

  let query = $state('')
  let filter = $state<BookFormat | 'all' | 'finished'>('all')
  let menuFor = $state<string | null>(null)
  let adding = $state(false)
  let sorting = $state(false)
  let prefs = $derived(appSettings.shelf)
  let attention = $derived(downloads.attention)

  let shelf = $derived(library.visible)
  let formats = $derived([...new Set(shelf.map((b) => b.format))].sort())
  // With Hide finished on, finished books live under their own "Finished" filter.
  let finishedChip = $derived(prefs.hideFinished && shelf.some((b) => b.finished))
  let shown = $derived.by(() => {
    const q = query.trim().toLowerCase()
    return shelf.filter(
      (b) =>
        (filter === 'finished' ? b.finished : (filter === 'all' || b.format === filter) && !(prefs.hideFinished && b.finished)) &&
        (!q || [b.title, b.author, b.series ?? ''].some((t) => t.toLowerCase().includes(q))),
    )
  })
  // Searching lists matching books one by one; otherwise series stack.
  let items = $derived(shelfItems(shown, prefs.sort, prefs.groupSeries && !query.trim()))
  let current = $derived(query ? undefined : library.current)
  let menuBook = $derived(menuFor ? library.get(menuFor) : undefined)

  $effect(() => {
    if (filter === 'finished' ? !finishedChip : filter !== 'all' && !formats.includes(filter)) filter = 'all'
  })

  function open(b: BookRecord) {
    menuFor = null
    nav.go({ name: 'reader', bookId: b.id })
  }

</script>

<div class="screen library">
  <h1 class="sr-only">Library</h1>
  <div class="top">
    <label class="search">
      <Icon name="search" size={18} />
      <span class="sr-only">Search library</span>
      <input type="search" placeholder="Search" bind:value={query} />
    </label>
    <button class="round" aria-label="Downloads" onclick={() => nav.go({ name: 'downloads' })}>
      <Icon name="download" />
      {#if attention > 0}<span class="badge" aria-hidden="true">{attention}</span>{/if}
    </button>
    <button class="round" aria-label="Settings" onclick={() => nav.go({ name: 'settings' })}>
      <Icon name="gear" />
    </button>
  </div>

  {#if current}
    {@const pct = Math.round(current.progress * 100)}
    <button class="hero" onclick={() => open(current)}>
      <span class="glow" aria-hidden="true"></span>
      <div class="hero-cover"><Cover book={current} small /></div>
      <div class="hero-text">
        <span class="label">CONTINUE READING</span>
        <span class="hero-title">{current.title}</span>
        <span class="hero-where">{current.where ?? `${pct}%`}</span>
        <div class="hero-bar"><div style:width="{pct}%"></div></div>
      </div>
    </button>
  {/if}

  <div class="filters">
    <div class="chips" role="group" aria-label="Filter books">
      {#if formats.length > 1 || finishedChip}
        {#each ['all', ...(formats.length > 1 ? formats : []), ...(finishedChip ? ['finished'] : [])] as f (f)}
          <button class="chip" aria-pressed={filter === f} onclick={() => (filter = f as typeof filter)}>
            {f === 'all' ? 'All' : f === 'finished' ? 'Finished' : f.toUpperCase()}
          </button>
        {/each}
      {/if}
    </div>
    <button class="sort" aria-label="Sort: {SORT_SHORT[prefs.sort]}" onclick={() => (sorting = true)}>
      <Icon name="sort" size={16} stroke={2} />
      {SORT_SHORT[prefs.sort]}
    </button>
  </div>

  {#if items.length}
    <div class="grid">
      {#each items as item (item.kind === 'book' ? item.book.id : `series:${item.name}`)}
        {#if item.kind === 'book'}
          <BookCard book={item.book} onopen={() => open(item.book)} onmenu={() => (menuFor = item.book.id)} />
        {:else}
          <SeriesCard name={item.name} books={item.books} onopen={() => nav.go({ name: 'series', series: item.name })} />
        {/if}
      {/each}
    </div>
  {:else if library.loaded && !library.busy}
    <p class="empty muted">{query ? 'No matching books.' : shelf.length ? 'All your books are finished.' : 'No books yet.'}</p>
  {/if}
</div>

<button class="add" onclick={() => (adding = true)} disabled={library.busy > 0}>
  <Icon name="plus" size={22} stroke={2.6} />
  {library.busy > 0 ? 'Adding…' : 'Add book'}
</button>

{#if adding}
  <AddSheet
    onclose={() => (adding = false)}
    onchoosefiles={() => {
      adding = false
      void chooseFiles()
    }}
    ondownload={() => {
      adding = false
      nav.go({ name: 'downloads' })
    }} />
{/if}

{#if sorting}
  <SortSheet onclose={() => (sorting = false)} />
{/if}

{#if menuBook}
  <BookMenu book={menuBook} onclose={() => (menuFor = null)} onopen={open} />
{/if}

<style>
  .library {
    padding-top: 0;
    padding-left: calc(20px + var(--safe-left));
    padding-right: calc(20px + var(--safe-right));
    padding-bottom: calc(100px + var(--safe-bottom));
    gap: 18px;
  }
  /* Search and buttons stay put while the library scrolls under them. */
  .top {
    display: flex;
    align-items: center;
    gap: 6px;
    position: sticky;
    top: 0;
    z-index: 5;
    flex-shrink: 0;
    margin: 0 calc(-20px - var(--safe-right)) -8px calc(-20px - var(--safe-left));
    padding: calc(18px + var(--safe-top)) calc(20px + var(--safe-right)) 8px calc(20px + var(--safe-left));
    background: var(--ui-bg);
  }
  .search {
    flex: 1;
    min-width: 0;
    height: 44px;
    border-radius: 22px;
    background: var(--ui-chip);
    color: var(--ui-muted);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 14px;
  }
  .search input {
    flex: 1;
    min-width: 0;
    border: none;
    background: transparent;
    font-size: 15px;
    color: var(--ui-text);
    outline: none;
  }
  .search input::placeholder {
    color: var(--ui-muted);
  }
  .round {
    position: relative;
    width: 44px;
    height: 44px;
    border-radius: 22px;
    border: none;
    background: var(--ui-chip);
    color: var(--ui-text);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .badge {
    position: absolute;
    top: 4px;
    right: 3px;
    min-width: 16px;
    height: 16px;
    border-radius: 8px;
    background: var(--ui-badge);
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 0 0 2px var(--ui-bg);
  }
  .hero {
    position: relative;
    overflow: hidden;
    display: flex;
    gap: 16px;
    align-items: center;
    text-align: left;
    padding: 18px;
    border-radius: 20px;
    border: none;
    background: var(--ui-hero);
    color: var(--ui-hero-text);
    flex-shrink: 0;
  }
  .glow {
    position: absolute;
    right: -40px;
    top: -50px;
    width: 170px;
    height: 170px;
    border-radius: 85px;
    background: var(--ui-hero-glow);
  }
  .hero-cover {
    position: relative;
    width: 78px;
    height: 117px;
    border-radius: 4px;
    overflow: hidden;
    flex-shrink: 0;
    box-shadow: 0 10px 22px rgba(0, 0, 0, 0.35);
  }
  .hero-text {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  .label {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    color: var(--ui-hero-label);
  }
  .hero-title {
    font-family: var(--font-book);
    font-size: 20px;
    font-weight: 600;
    line-height: 1.2;
  }
  .hero-where {
    font-size: 13px;
    color: var(--ui-hero-muted);
  }
  .hero-bar {
    height: 5px;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.18);
    margin-top: 4px;
  }
  .hero-bar div {
    min-width: 10px;
    height: 5px;
    border-radius: 3px;
    background: var(--ui-hero-label);
  }
  .filters {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .filters .chips {
    flex: 1;
    min-width: 0;
  }
  .sort {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    height: 36px;
    padding: 0 14px;
    border-radius: 18px;
    border: 1px solid var(--ui-line);
    background: var(--ui-surface);
    color: var(--ui-text);
    font-size: 14px;
    font-weight: 600;
  }
  .chips {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .chip {
    height: 34px;
    padding: 0 13px;
    border-radius: 17px;
    font-size: 13px;
    font-weight: 600;
    border: none;
    background: var(--ui-chip);
    color: var(--ui-text);
  }
  .chip[aria-pressed='true'] {
    background: var(--ui-accent);
    color: var(--ui-accent-text);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px 14px;
  }
  @media (min-width: 560px) {
    .grid {
      grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
    }
  }
  .empty {
    margin: 40px 0 0;
    text-align: center;
    font-size: 14px;
  }
  .add {
    position: fixed;
    right: calc(20px + var(--safe-right));
    bottom: calc(28px + var(--safe-bottom));
    height: 56px;
    padding: 0 22px 0 18px;
    border-radius: 18px;
    border: none;
    background: var(--ui-accent);
    color: var(--ui-accent-text);
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 15px;
    font-weight: 700;
    box-shadow:
      0 8px 22px var(--ui-shadow),
      0 2px 6px rgba(0, 0, 0, 0.18);
    z-index: 10;
  }
  .add:disabled {
    opacity: 0.8;
  }
</style>
