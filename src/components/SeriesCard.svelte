<script lang="ts">
  import Cover from './Cover.svelte'
  import type { BookRecord } from '../lib/db'
  import { progressOf } from '../lib/shelf'

  let { name, books, onopen }: { name: string; books: BookRecord[]; onopen: () => void } = $props()
  let pct = $derived(Math.round((books.reduce((s, b) => s + progressOf(b), 0) / books.length) * 100))
</script>

<!-- One stacked cover for a whole series; tapping it opens the series. -->
<button class="card" aria-label="{name}, series of {books.length}" onclick={onopen} data-testid="series-card">
  <div class="stack">
    <span class="layer two" aria-hidden="true"></span>
    <span class="layer one" aria-hidden="true"></span>
    <div class="art">
      <Cover book={books[0]} />
      <span class="badge">Series · {books.length}</span>
    </div>
  </div>
  <span
    class="track"
    role="progressbar"
    aria-label="Series progress"
    aria-valuenow={pct}
    aria-valuemin={0}
    aria-valuemax={100}><span style:width="{pct}%"></span></span>
</button>

<style>
  .card {
    display: flex;
    flex-direction: column;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--ui-text);
    text-align: left;
  }
  .stack {
    position: relative;
    width: 100%;
    aspect-ratio: 2 / 3;
  }
  .layer {
    position: absolute;
    inset: 0;
    border-radius: 4px 4px 0 0;
    background: var(--ui-chip);
    box-shadow: 0 2px 6px var(--ui-shadow);
  }
  .layer.two {
    transform: translate(8px, -8px);
    filter: brightness(0.9);
  }
  .layer.one {
    transform: translate(4px, -4px);
  }
  .art {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 4px 4px 0 0;
    overflow: hidden;
    box-shadow: 0 8px 16px var(--ui-shadow);
  }
  .badge {
    position: absolute;
    left: 6px;
    bottom: 6px;
    font-size: 11px;
    font-weight: 700;
    padding: 3px 8px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.6);
    color: #fff;
  }
  .track {
    display: block;
    height: 4px;
    border-radius: 0 0 4px 4px;
    background: var(--ui-chip);
    overflow: hidden;
  }
  .track span {
    display: block;
    height: 4px;
    background: var(--ui-accent);
  }
</style>
