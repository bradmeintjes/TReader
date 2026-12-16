<script lang="ts">
  import Icon from './Icon.svelte'
  import type { HighlightColor } from '../lib/db'
  import { COLOR_STYLE, HIGHLIGHT_COLORS } from '../lib/reader/highlights'

  let {
    rect,
    current,
    oncolor,
    onnote,
    onlookup,
    oncopy,
  }: {
    /** The selection, in screen coordinates. */
    rect: DOMRect
    /** Colour of the highlight already on this text, if any. */
    current?: HighlightColor
    oncolor: (c: HighlightColor) => void
    onnote: () => void
    onlookup: () => void
    oncopy: () => void
  } = $props()

  const W = Math.min(340, window.innerWidth - 24)
  const H = 52
  // Above the selection when there is room under the top bar, else below it.
  let above = $derived(rect.top - H - 14 > 70)
  let top = $derived(above ? rect.top - H - 12 : rect.bottom + 12)
  let left = $derived(
    Math.max(12, Math.min(window.innerWidth - W - 12, rect.left + rect.width / 2 - W / 2)),
  )
  let arrow = $derived(Math.max(18, Math.min(W - 18, rect.left + rect.width / 2 - left)))
</script>

<div
  class="bar"
  role="toolbar"
  aria-label="Highlight"
  style:top="{top}px"
  style:left="{left}px"
  style:width="{W}px"
  style:height="{H}px"
  style:--arrow="{arrow}px"
  class:below={!above}>
  <div class="swatches">
    {#each HIGHLIGHT_COLORS as c (c)}
      <button
        class="swatch"
        aria-label="Highlight {COLOR_STYLE[c].name.toLowerCase()}"
        aria-pressed={current === c}
        style:background={COLOR_STYLE[c].swatch}
        onclick={() => oncolor(c)}></button>
    {/each}
  </div>
  <span class="sep"></span>
  <button class="act" onclick={onnote}><Icon name="note" size={16} stroke={1.8} />Note</button>
  <button class="act" onclick={onlookup}><Icon name="lookup" size={16} stroke={1.8} />Look up</button>
  <button class="act" onclick={oncopy}><Icon name="copy" size={16} stroke={1.8} />Copy</button>
</div>

<style>
  .bar {
    position: fixed;
    z-index: 15;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    border-radius: 14px;
    background: var(--ui-hero);
    color: #fff;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
  }
  .bar::after {
    content: '';
    position: absolute;
    left: calc(var(--arrow) - 8px);
    bottom: -7px;
    border: 8px solid transparent;
    border-bottom: 0;
    border-top-color: var(--ui-hero);
  }
  .bar.below::after {
    bottom: auto;
    top: -7px;
    border: 8px solid transparent;
    border-top: 0;
    border-bottom-color: var(--ui-hero);
  }
  .swatches {
    display: flex;
    gap: 7px;
    padding-left: 2px;
  }
  .swatch {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 2px solid transparent;
    padding: 0;
  }
  .swatch[aria-pressed='true'] {
    border-color: #fff;
    box-shadow: 0 0 0 2px var(--ui-hero) inset;
  }
  .sep {
    width: 1px;
    height: 28px;
    background: rgba(255, 255, 255, 0.25);
    margin: 0 4px;
  }
  .act {
    flex: 1 1 0;
    min-width: 0;
    height: 44px;
    padding: 0 2px;
    white-space: nowrap;
    line-height: 1.2;
    border: none;
    background: transparent;
    color: #fff;
    font-size: 12px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
  }
  .act :global(svg) {
    flex-shrink: 0;
  }
</style>
