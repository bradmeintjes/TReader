<script lang="ts">
  import BookMenu from '../components/BookMenu.svelte'
  import Cover from '../components/Cover.svelte'
  import ScreenHeader from '../components/ScreenHeader.svelte'
  import { longpress } from '../components/longpress'
  import type { BookRecord } from '../lib/db'
  import { library } from '../lib/library.svelte'
  import { nav } from '../lib/nav.svelte'
  import { bookStatus, inSeriesOrder, progressOf, seriesLine, upNext } from '../lib/shelf'

  let { series }: { series: string } = $props()
  let books = $derived(inSeriesOrder(library.visible.filter((b) => b.series === series)))
  let next = $derived(upNext(books))
  let menuFor = $state<string | null>(null)
  let menuBook = $derived(menuFor ? library.get(menuFor) : undefined)

  function open(b: BookRecord) {
    menuFor = null
    nav.go({ name: 'reader', bookId: b.id })
  }
</script>

<div class="screen series">
  <ScreenHeader title={series} />
  <p class="line muted">{seriesLine(books)}</p>

  {#if books.length}
    <div class="card-list">
      {#each books as b, i (b.id)}
        <button
          class="row"
          class:divided={i > 0}
          aria-label="{b.title}, {bookStatus(b)}"
          data-testid="series-book"
          onclick={() => open(b)}
          use:longpress={() => (menuFor = b.id)}>
          <span class="thumb">
            <Cover book={b} small />
            <span class="bar"><span style:width="{Math.round(progressOf(b) * 100)}%"></span></span>
          </span>
          <span class="text">
            <span class="num">Book {b.seriesIndex ?? i + 1}</span>
            <span class="title">{b.title}</span>
            <span class="status muted">{bookStatus(b)}</span>
          </span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="empty muted">No books left in this series.</p>
  {/if}

  {#if next}
    <div class="next" data-testid="up-next">
      <span class="next-text">
        <span class="label">UP NEXT</span>
        <span class="next-title">{next.title}</span>
      </span>
      <button class="go" onclick={() => open(next)}>{next.progress > 0 ? 'Continue' : 'Start'}</button>
    </div>
  {/if}
</div>

{#if menuBook}
  <BookMenu book={menuBook} onclose={() => (menuFor = null)} onopen={open} />
{/if}

<style>
  .series {
    gap: 12px;
  }
  .line {
    margin: -10px 0 4px 36px;
    font-size: 13px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 12px 14px;
    border: none;
    background: transparent;
    color: var(--ui-text);
    text-align: left;
    -webkit-touch-callout: none;
  }
  .divided {
    border-top: 1px solid var(--ui-line);
  }
  .thumb {
    width: 56px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
  }
  .thumb :global(.cover) {
    border-radius: 3px 3px 0 0;
  }
  .bar {
    height: 3px;
    background: var(--ui-chip);
  }
  .bar span {
    display: block;
    height: 3px;
    background: var(--ui-accent);
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .num {
    font-size: 12px;
    font-weight: 700;
    color: var(--ui-accent);
  }
  .title {
    font-family: var(--font-book);
    font-size: 16px;
    font-weight: 600;
  }
  .status {
    font-size: 13px;
  }
  .next {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 16px;
    border-radius: 16px;
    background: var(--ui-hero);
    color: var(--ui-hero-text);
  }
  .next-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .label {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    color: var(--ui-hero-label);
  }
  .next-title {
    font-family: var(--font-book);
    font-size: 16px;
    font-weight: 600;
  }
  .go {
    height: 38px;
    padding: 0 16px;
    border: none;
    border-radius: 12px;
    background: var(--ui-hero-label);
    color: var(--ui-hero);
    font-size: 14px;
    font-weight: 700;
  }
  .empty {
    text-align: center;
    margin-top: 40px;
  }
</style>
