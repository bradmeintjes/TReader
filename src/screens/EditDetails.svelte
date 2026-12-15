<script lang="ts">
  import Cover from '../components/Cover.svelte'
  import Icon from '../components/Icon.svelte'
  import ScreenHeader from '../components/ScreenHeader.svelte'
  import { thumbnail } from '../lib/bookmeta'
  import type { BookRecord } from '../lib/db'
  import { library } from '../lib/library.svelte'
  import { nav } from '../lib/nav.svelte'
  import { toast } from '../lib/toast.svelte'

  let { bookId }: { bookId: string } = $props()
  // svelte-ignore state_referenced_locally
  const book = library.get(bookId)

  // A draft of the details; nothing changes until Save.
  let title = $state(book?.title ?? '')
  let author = $state(book?.author ?? '')
  let series = $state(book?.series ?? '')
  let number = $state(book?.seriesIndex === undefined ? '' : String(book.seriesIndex))
  let summary = $state(book?.description ?? '')
  let cover = $state<Blob | undefined>(book?.cover)
  let coverSource = $state<BookRecord['coverSource']>(book?.coverSource ?? (book?.cover ? 'file' : undefined))
  let busy = $state(false)
  let picker = $state<HTMLInputElement>()

  let preview = $derived(book ? { ...book, title: title || book.title, author, cover } : undefined)
  let caption = $derived(!cover ? 'Generated cover' : coverSource === 'custom' ? 'Your image' : 'Cover from the book')
  let numberValid = $derived(number.trim() === '' || Number.isFinite(Number(number)))
  let canSave = $derived(!!title.trim() && numberValid && !busy)

  async function chooseImage(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0]
    ;(e.currentTarget as HTMLInputElement).value = ''
    if (!file) return
    try {
      cover = await thumbnail(file)
      coverSource = 'custom'
    } catch {
      toast.show("Can't use that image.")
    }
  }

  async function fromBook() {
    busy = true
    try {
      const meta = await library.fileDetails(bookId)
      if (meta?.cover) {
        cover = meta.cover
        coverSource = 'file'
      } else toast.show('This book has no cover page.')
    } catch {
      toast.show("Couldn't read the book.")
    } finally {
      busy = false
    }
  }

  /** Fill the form with what the file says; Save keeps it. */
  async function reset() {
    busy = true
    try {
      const meta = await library.fileDetails(bookId)
      if (!meta) return
      title = meta.title || book!.title
      author = meta.author
      series = meta.series
      number = meta.seriesIndex === undefined ? '' : String(meta.seriesIndex)
      summary = meta.description
      cover = meta.cover
      coverSource = meta.cover ? 'file' : undefined
    } catch {
      toast.show("Couldn't read the book.")
    } finally {
      busy = false
    }
  }

  async function save() {
    if (!canSave) return
    await library.update(bookId, {
      title: title.trim(),
      author: author.trim(),
      series: series.trim(),
      seriesIndex: series.trim() && number.trim() ? Number(number) : undefined,
      description: summary.trim(),
      cover,
      coverSource,
    })
    toast.show('Details saved.')
    nav.back()
  }
</script>

<div class="screen edit">
  <ScreenHeader title="Edit details">
    {#snippet actions()}
      <button class="save" disabled={!canSave} onclick={save}>Save</button>
    {/snippet}
  </ScreenHeader>

  {#if preview}
    <div class="cover-row">
      <div class="thumb" data-testid="edit-cover"><Cover book={preview} small /></div>
      <div class="cover-actions">
        <button class="pill" onclick={() => picker?.click()} disabled={busy}>
          <Icon name="image" size={16} />Choose an image
        </button>
        <button class="pill" onclick={fromBook} disabled={busy}>
          <Icon name="page" size={16} />Use a page from the book
        </button>
        <span class="caption muted" data-testid="cover-caption">{caption}</span>
      </div>
      <input bind:this={picker} type="file" accept="image/*" hidden onchange={chooseImage} />
    </div>

    <label class="field">
      <span>Title</span>
      <input bind:value={title} aria-invalid={!title.trim()} />
    </label>
    <label class="field">
      <span>Author</span>
      <input bind:value={author} />
    </label>
    <div class="pair">
      <label class="field grow">
        <span>Series</span>
        <input bind:value={series} placeholder="None" />
      </label>
      <label class="field num">
        <span>Number</span>
        <input bind:value={number} inputmode="decimal" aria-invalid={!numberValid} />
      </label>
    </div>
    <label class="field">
      <span>Summary</span>
      <textarea bind:value={summary} rows="4" placeholder="No summary"></textarea>
    </label>
    <button class="reset" onclick={reset} disabled={busy}>Reset to the file's details</button>
  {:else}
    <p class="muted">This book is no longer in your library.</p>
  {/if}
</div>

<style>
  .edit {
    gap: 14px;
  }
  .save {
    margin-left: auto;
    height: 40px;
    padding: 0 18px;
    border: none;
    border-radius: 14px;
    background: var(--ui-accent);
    color: var(--ui-accent-text);
    font-size: 15px;
    font-weight: 700;
  }
  .save:disabled {
    opacity: 0.4;
  }
  .cover-row {
    display: flex;
    gap: 16px;
    align-items: center;
  }
  .thumb {
    width: 96px;
    aspect-ratio: 2 / 3;
    flex-shrink: 0;
    border-radius: 3px;
    overflow: hidden;
    box-shadow: 0 6px 14px var(--ui-shadow);
  }
  .cover-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
  }
  .pill {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 38px;
    padding: 0 14px;
    border: none;
    border-radius: 12px;
    background: var(--ui-chip);
    color: var(--ui-text);
    font-size: 14px;
    font-weight: 600;
  }
  .caption {
    font-size: 12px;
    padding-left: 2px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ui-muted);
  }
  .field input,
  .field textarea {
    font: inherit;
    font-size: 15px;
    font-weight: 400;
    color: var(--ui-text);
    background: var(--ui-surface);
    border: 1px solid var(--ui-line);
    border-radius: 12px;
    padding: 12px 14px;
  }
  .field textarea {
    resize: vertical;
    line-height: 1.45;
  }
  .field input[aria-invalid='true'] {
    border-color: var(--ui-err);
  }
  .pair {
    display: flex;
    gap: 10px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .num {
    width: 84px;
  }
  .num input {
    width: 100%;
    box-sizing: border-box;
  }
  .reset {
    align-self: center;
    border: none;
    background: transparent;
    color: var(--ui-accent);
    font-size: 14px;
    font-weight: 700;
    padding: 10px;
  }
</style>
