<script lang="ts">
  import BottomSheet from './BottomSheet.svelte'
  import Cover from './Cover.svelte'
  import Icon from './Icon.svelte'
  import type { BookRecord } from '../lib/db'
  import { formatSize } from '../lib/formats'
  import { library } from '../lib/library.svelte'
  import { nav } from '../lib/nav.svelte'

  let {
    book,
    onclose,
    onopen,
  }: { book: BookRecord; onclose: () => void; onopen?: (b: BookRecord) => void } = $props()

  let details = $state(false)
  // The summary is kept with the book; older books read it from the file once.
  let summary = $derived(book.description)
  let expanded = $state(false)
  $effect(() => {
    if (book.description === undefined) void library.description(book.id)
  })
  $effect.pre(() => {
    void book.id
    expanded = false
  })
  let pct = $derived(Math.round((book.finished ? 1 : book.progress) * 100))
  const date = (t?: number) => (t ? new Date(t).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Never')

  async function toggleFinished() {
    await library.setFinished(book.id, !book.finished)
    onclose()
  }
  async function remove() {
    await library.remove(book.id)
    onclose()
  }
</script>

<BottomSheet label="Book options" {onclose}>
  <div class="head">
    <div class="thumb"><Cover {book} small /></div>
    <div class="info">
      <span class="title">{book.title}</span>
      <span class="muted">{[book.author, book.format.toUpperCase(), formatSize(book.size)].filter(Boolean).join(' · ')}</span>
      <span class="muted">{book.finished ? 'Finished' : [pct + '%', book.where].filter(Boolean).join(' · ')}</span>
      <div class="bar"><div style:width="{pct}%"></div></div>
    </div>
  </div>

  {#if summary}
    <button
      class="summary"
      class:expanded
      aria-label={expanded ? 'Summary' : 'Summary, tap to read all'}
      aria-expanded={expanded}
      data-testid="book-summary"
      onclick={() => (expanded = !expanded)}>
      <span class="text">{summary}</span>
    </button>
  {/if}

  {#if details}
    <dl class="details">
      <dt>Title</dt><dd>{book.title}</dd>
      <dt>Author</dt><dd>{book.author || 'Unknown'}</dd>
      <dt>Format</dt><dd>{book.format.toUpperCase()}</dd>
      <dt>Size</dt><dd>{formatSize(book.size)}</dd>
      <dt>Added</dt><dd>{date(book.addedAt)}</dd>
      <dt>Last read</dt><dd>{date(book.openedAt)}</dd>
      {#if summary === ''}<dt>Summary</dt><dd class="muted">Not included in this book</dd>{/if}
    </dl>
  {:else}
    {#if onopen}
      <button class="item" onclick={() => onopen(book)}>
        <Icon name="book" stroke={1.9} />
        {book.openedAt ? 'Continue reading' : 'Start reading'}
      </button>
    {/if}
    <button class="item" onclick={toggleFinished}>
      <Icon name="check" stroke={1.9} />
      {book.finished ? 'Mark as not finished' : 'Mark as finished'}
    </button>
    <button class="item" onclick={() => (details = true)}>
      <Icon name="info" stroke={1.9} />
      Book details
    </button>
    <button
      class="item"
      onclick={() => {
        const bookId = book.id
        onclose()
        nav.go({ name: 'edit', bookId })
      }}>
      <Icon name="pencil" stroke={1.9} />
      Edit details
    </button>
    <button class="item danger" onclick={remove}>
      <Icon name="trash" stroke={1.9} />
      Remove from library
    </button>
  {/if}
</BottomSheet>

<style>
  .head {
    display: flex;
    gap: 14px;
    align-items: center;
    padding: 0 8px 16px;
    border-bottom: 1px solid var(--ui-line);
  }
  .thumb {
    width: 56px;
    height: 84px;
    border-radius: 3px;
    overflow: hidden;
    flex-shrink: 0;
    box-shadow: 0 3px 10px var(--ui-shadow);
  }
  .info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
  }
  .title {
    font-family: var(--font-book);
    font-size: 18px;
    font-weight: 600;
  }
  .bar {
    height: 3px;
    border-radius: 2px;
    background: var(--ui-chip);
    margin-top: 4px;
  }
  .bar div {
    height: 3px;
    border-radius: 2px;
    background: var(--ui-accent);
  }
  .summary {
    display: block;
    width: 100%;
    margin: 0;
    padding: 12px 10px 14px;
    border: none;
    border-bottom: 1px solid var(--ui-line);
    background: transparent;
    color: var(--ui-text);
    text-align: left;
    font: inherit;
    font-size: 14px;
    line-height: 1.45;
  }
  .text {
    white-space: pre-line;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
    overflow: hidden;
  }
  .expanded .text {
    display: block;
    -webkit-line-clamp: unset;
    line-clamp: unset;
    max-height: 40vh;
    overflow-y: auto;
  }
  .item {
    height: 52px;
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 0 10px;
    border: none;
    border-radius: 12px;
    background: transparent;
    color: var(--ui-text);
    font-size: 15px;
    font-weight: 500;
    text-align: left;
  }
  .item :global(svg) {
    flex-shrink: 0;
  }
  .danger {
    color: var(--ui-err);
  }
  .details {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 10px 16px;
    margin: 16px 10px 4px;
    font-size: 14px;
  }
  dt {
    color: var(--ui-muted);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
</style>
