<script lang="ts">
  import { onMount } from 'svelte'
  import { fly } from 'svelte/transition'
  import Icon from './Icon.svelte'
  import { nav } from '../lib/nav.svelte'
  import type { ReaderSession, SearchHit } from '../lib/reader/session.svelte'

  let {
    session,
    initial = '',
    onclose,
    ongo,
  }: { session: ReaderSession; initial?: string; onclose: () => void; ongo: (cfi: string) => void } = $props()

  // svelte-ignore state_referenced_locally
  let query = $state(initial)
  let hits = $state<SearchHit[]>([])
  let searching = $state(false)
  let searched = $state('')
  let input: HTMLInputElement

  onMount(() => {
    // From the dictionary's "In this book": search straight away.
    if (initial) void run()
    else input.focus()
    return nav.pushOverlay(() => onclose())
  })

  async function run(e?: SubmitEvent) {
    e?.preventDefault()
    const q = query.trim()
    if (q.length < 2) return
    hits = []
    searching = true
    const finished = await session.search(q, (h) => (hits = [...hits, ...h]))
    if (finished) {
      searching = false
      searched = q
    }
  }
</script>

<button class="outside" aria-label="Close search" onclick={onclose}></button>
<div class="sheet" role="dialog" aria-label="Search in book" transition:fly={{ y: -40, duration: 150 }}>
  <form class="bar" onsubmit={run}>
    <Icon name="search" size={18} />
    <label class="sr-only" for="book-search">Search in book</label>
    <input id="book-search" bind:this={input} type="search" enterkeyhint="search" placeholder="Search in book" bind:value={query} />
    <button type="button" class="x" aria-label="Close search" onclick={onclose}><Icon name="close" size={16} /></button>
  </form>
  {#if hits.length || searching || searched}
    <div class="results">
      {#each hits as h, i (h.cfi + i)}
        <button class="hit" onclick={() => ongo(h.cfi)}>
          {#if h.chapter}<span class="ch">{h.chapter}</span>{/if}
          <span class="ex">{h.pre}<mark>{h.match}</mark>{h.post}</span>
        </button>
      {/each}
      <p class="status">
        {#if searching}Searching…{:else if !hits.length}No results for “{searched}”.{:else}{hits.length}{hits.length >= 200 ? '+' : ''} results{/if}
      </p>
    </div>
  {/if}
</div>

<style>
  .outside {
    position: fixed;
    inset: 0;
    border: none;
    padding: 0;
    background: rgba(0, 0, 0, 0.2);
    z-index: 20;
  }
  .sheet {
    position: fixed;
    top: calc(8px + var(--safe-top));
    left: calc(8px + var(--safe-left));
    right: calc(8px + var(--safe-right));
    max-width: 560px;
    margin: 0 auto;
    z-index: 21;
    border-radius: 18px;
    background: var(--ui-surface);
    color: var(--ui-text);
    box-shadow: 0 8px 36px rgba(0, 0, 0, 0.25);
    display: flex;
    flex-direction: column;
    max-height: 70vh;
    overflow: hidden;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 6px 0 14px;
    height: 52px;
    color: var(--ui-muted);
    flex-shrink: 0;
  }
  .bar input {
    flex: 1;
    min-width: 0;
    border: none;
    background: transparent;
    color: var(--ui-text);
    font-size: 16px;
    outline: none;
  }
  .x {
    width: 40px;
    height: 40px;
    border: none;
    background: transparent;
    color: var(--ui-muted);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .results {
    overflow-y: auto;
    border-top: 1px solid var(--ui-line);
    padding: 4px 6px 6px;
  }
  .hit {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 10px 10px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: var(--ui-text);
    text-align: left;
  }
  .ch {
    font-size: 12px;
    font-weight: 600;
    color: var(--ui-accent);
  }
  .ex {
    font-family: var(--font-book);
    font-size: 14px;
    line-height: 1.45;
  }
  mark {
    background: var(--ui-chip);
    color: inherit;
    font-weight: 700;
    border-radius: 3px;
  }
  .status {
    margin: 0;
    padding: 10px;
    font-size: 12px;
    color: var(--ui-muted);
  }
</style>
