<script lang="ts">
  import BookCard from '../components/BookCard.svelte'
  import BookMenu from '../components/BookMenu.svelte'
  import Cover from '../components/Cover.svelte'
  import Icon from '../components/Icon.svelte'
  import type { BookFormat, BookRecord } from '../lib/db'
  import { library, type ImportResult } from '../lib/library.svelte'
  import { nav } from '../lib/nav.svelte'
  import { toast } from '../lib/toast.svelte'

  let query = $state('')
  let filter = $state<BookFormat | 'all'>('all')
  let menuFor = $state<string | null>(null)
  let fileInput: HTMLInputElement
  // Downloads needing attention (failed items). Wired up in the downloads milestone.
  let attention = $state(0)

  let shelf = $derived(library.visible)
  let formats = $derived([...new Set(shelf.map((b) => b.format))].sort())
  let shown = $derived.by(() => {
    const q = query.trim().toLowerCase()
    return shelf.filter(
      (b) =>
        (filter === 'all' || b.format === filter) &&
        (!q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)),
    )
  })
  let current = $derived(query ? undefined : library.current)
  let menuBook = $derived(menuFor ? library.get(menuFor) : undefined)

  $effect(() => {
    if (filter !== 'all' && !formats.includes(filter)) filter = 'all'
  })

  function open(b: BookRecord) {
    // The reader arrives in the next milestone; until then a tap shows the book menu.
    menuFor = b.id
  }

  function report(results: ImportResult[]) {
    const added = results.filter((r) => r.status === 'added' || r.status === 'restored').length
    const dupes = results.filter((r) => r.status === 'duplicate').length
    const bad = results.filter((r) => r.status === 'unsupported' || r.status === 'failed')
    const parts: string[] = []
    if (added) parts.push(added === 1 ? 'Added 1 book.' : `Added ${added} books.`)
    if (dupes) parts.push(dupes === 1 ? 'Already in your library.' : `${dupes} already in your library.`)
    if (bad.length === 1) parts.push(`Can't open ${'name' in bad[0] ? bad[0].name : 'that file'}.`)
    else if (bad.length > 1) parts.push(`Can't open ${bad.length} files.`)
    if (parts.length) toast.show(parts.join(' '))
  }

  async function onFiles(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const files = [...(input.files ?? [])]
    input.value = ''
    if (files.length) report(await library.importFiles(files))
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

  {#if formats.length > 1}
    <div class="chips" role="group" aria-label="Filter by format">
      {#each ['all', ...formats] as f (f)}
        <button class="chip" aria-pressed={filter === f} onclick={() => (filter = f as BookFormat | 'all')}>
          {f === 'all' ? 'All' : f.toUpperCase()}
        </button>
      {/each}
    </div>
  {/if}

  {#if shown.length}
    <div class="grid">
      {#each shown as b (b.id)}
        <BookCard book={b} onopen={() => open(b)} onmenu={() => (menuFor = b.id)} />
      {/each}
    </div>
  {:else if library.loaded && !library.busy}
    <p class="empty muted">{query ? 'No matching books.' : 'No books yet.'}</p>
  {/if}
</div>

<button class="add" onclick={() => fileInput.click()} disabled={library.busy > 0}>
  <Icon name="plus" size={22} stroke={2.6} />
  {library.busy > 0 ? 'Adding…' : 'Add book'}
</button>
<input
  bind:this={fileInput}
  class="sr-only"
  type="file"
  multiple
  tabindex="-1"
  aria-hidden="true"
  data-testid="file-input"
  onchange={onFiles} />

{#if menuBook}
  <BookMenu book={menuBook} onclose={() => (menuFor = null)} />
{/if}

<style>
  .library {
    padding-top: calc(18px + var(--safe-top));
    padding-left: calc(20px + var(--safe-left));
    padding-right: calc(20px + var(--safe-right));
    padding-bottom: calc(100px + var(--safe-bottom));
    gap: 18px;
  }
  .top {
    display: flex;
    align-items: center;
    gap: 6px;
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
