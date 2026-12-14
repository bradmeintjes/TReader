<script lang="ts">
  import type { BookRecord } from '../lib/db'

  // Cover art, or a drawn cover in the mockups' style when the book has none.
  let { book, small = false }: { book: BookRecord; small?: boolean } = $props()

  const palettes = [
    ['#1F4E5F', '#F2D49B'],
    ['#5A1A1F', '#F1DCC9'],
    ['#2E2A44', '#D6E3C3'],
    ['#C9A54A', '#22201A'],
    ['#3F5D3A', '#F4EEDC'],
    ['#18344F', '#E8EEF2'],
  ]
  const pick = (id: string) => palettes[parseInt(id.slice(0, 6), 16) % palettes.length] ?? palettes[0]

  let url = $state<string | null>(null)
  $effect(() => {
    if (!book.cover) {
      url = null
      return
    }
    const u = URL.createObjectURL(book.cover)
    url = u
    return () => URL.revokeObjectURL(u)
  })
  let [bg, fg] = $derived(pick(book.id))
</script>

{#if url}
  <img class="cover" src={url} alt="" draggable="false" />
{:else}
  <div class="cover drawn" class:small style:background={bg} style:color={fg}>
    <span class="title">{book.title}</span>
    <span class="author">{book.author}</span>
  </div>
{/if}

<style>
  .cover {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .drawn {
    padding: 24px 9px 9px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
  }
  .title {
    font-family: var(--font-book);
    font-size: 13px;
    line-height: 1.2;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .author {
    font-size: 8px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .small {
    padding: 7px 6px;
  }
  .small .title {
    font-size: 10px;
  }
  .small .author {
    font-size: 6px;
  }
</style>
