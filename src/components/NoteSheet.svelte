<script lang="ts">
  import BottomSheet from './BottomSheet.svelte'
  import type { HighlightColor } from '../lib/db'
  import { COLOR_STYLE, HIGHLIGHT_COLORS } from '../lib/reader/highlights'

  let {
    text,
    note: initialNote = '',
    color: initialColor,
    saved,
    onsave,
    ondelete,
    onclose,
  }: {
    text: string
    note?: string
    color: HighlightColor
    /** Already a highlight (so it can be deleted). */
    saved: boolean
    onsave: (note: string, color: HighlightColor) => void
    ondelete: () => void
    onclose: () => void
  } = $props()

  // svelte-ignore state_referenced_locally
  let note = $state(initialNote)
  // svelte-ignore state_referenced_locally
  let color = $state<HighlightColor>(initialColor)
</script>

<BottomSheet label="Note" {onclose}>
  <h2>Note</h2>
  <blockquote style:border-color={COLOR_STYLE[color].ink}>{text}</blockquote>
  <!-- svelte-ignore a11y_autofocus -->
  <textarea aria-label="Note" placeholder="Add a note…" rows="4" bind:value={note} autofocus={!initialNote}></textarea>
  <div class="row">
    <div class="swatches" role="radiogroup" aria-label="Highlight colour">
      {#each HIGHLIGHT_COLORS as c (c)}
        <button
          class="swatch"
          role="radio"
          aria-checked={color === c}
          aria-label={COLOR_STYLE[c].name}
          style:background={COLOR_STYLE[c].swatch}
          onclick={() => (color = c)}></button>
      {/each}
    </div>
    {#if saved}
      <button class="delete" onclick={ondelete}>Delete highlight</button>
    {/if}
  </div>
  <div class="buttons">
    <button class="cancel" onclick={onclose}>Cancel</button>
    <button class="save" onclick={() => onsave(note.trim(), color)}>Save</button>
  </div>
</BottomSheet>

<style>
  h2 {
    margin: 0 6px 10px;
    font-size: 17px;
    font-weight: 700;
  }
  blockquote {
    margin: 0 6px 12px;
    padding: 2px 0 2px 12px;
    border-left: 3px solid;
    font-family: var(--font-book);
    font-size: 14px;
    line-height: 1.45;
    color: var(--ui-muted);
    max-height: 6em;
    overflow-y: auto;
  }
  textarea {
    margin: 0 6px;
    padding: 12px 14px;
    border: 2px solid var(--ui-accent);
    border-radius: 14px;
    background: var(--ui-surface);
    color: var(--ui-text);
    font: inherit;
    font-size: 15px;
    line-height: 1.45;
    resize: none;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 12px 6px;
  }
  .swatches {
    display: flex;
    gap: 10px;
  }
  .swatch {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 2px solid transparent;
    padding: 0;
  }
  .swatch[aria-checked='true'] {
    border-color: var(--ui-accent);
    box-shadow: 0 0 0 2px var(--ui-surface) inset;
  }
  .delete {
    border: none;
    background: transparent;
    color: var(--ui-err);
    font-size: 14px;
    font-weight: 600;
    padding: 8px 0;
  }
  .buttons {
    display: flex;
    gap: 10px;
    margin: 4px 6px 0;
  }
  .buttons button {
    flex: 1;
    height: 46px;
    border: none;
    border-radius: 12px;
    font-size: 15px;
    font-weight: 700;
  }
  .cancel {
    background: var(--ui-chip);
    color: var(--ui-text);
  }
  .save {
    background: var(--ui-accent);
    color: var(--ui-accent-text);
  }
</style>
