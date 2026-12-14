<script lang="ts">
  import Cover from './Cover.svelte'
  import { longpress } from './longpress'
  import type { BookRecord } from '../lib/db'

  let { book, onopen, onmenu }: { book: BookRecord; onopen: () => void; onmenu: () => void } = $props()
  let pct = $derived(Math.round((book.finished ? 1 : book.progress) * 100))
</script>

<button class="card" aria-label={book.title} onclick={onopen} use:longpress={onmenu}>
  <div class="art">
    <Cover {book} />
    <span class="fmt">{book.format.toUpperCase()}</span>
  </div>
  <span
    class="track"
    role="progressbar"
    aria-label="Reading progress"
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
    -webkit-touch-callout: none;
  }
  .art {
    position: relative;
    width: 100%;
    aspect-ratio: 2 / 3;
    border-radius: 4px 4px 0 0;
    overflow: hidden;
    box-shadow: 0 8px 16px var(--ui-shadow);
  }
  .fmt {
    position: absolute;
    top: 6px;
    right: 6px;
    font-size: 9px;
    font-weight: 700;
    padding: 2px 5px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.5);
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
