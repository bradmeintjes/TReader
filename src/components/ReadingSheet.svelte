<script lang="ts">
  import { onMount } from 'svelte'
  import { fly } from 'svelte/transition'
  import Icon from './Icon.svelte'
  import { nav } from '../lib/nav.svelte'
  import {
    FONT_STACKS,
    NIGHT,
    PAGE_THEMES,
    reading,
    type FontId,
    type PageThemeId,
    type ReadingSettings,
  } from '../lib/reading.svelte'
  import { appSettings } from '../lib/settings.svelte'

  let { pdf, onclose }: { pdf: boolean; onclose: () => void } = $props()

  onMount(() => nav.pushOverlay(() => onclose()))

  let s = $derived(reading.s)
  let custom = $state(false)
  let dark = $derived(appSettings.theme === 'dark')
  const set = (patch: Partial<ReadingSettings>) => void reading.set(patch)
  const lineNames = ['Tight', 'Normal', 'Relaxed', 'Airy']
  const marginNames = ['Narrow', 'Normal', 'Wide']
  const themeIds = Object.keys(PAGE_THEMES) as PageThemeId[]

  function tile(id: PageThemeId) {
    const t = PAGE_THEMES[id]
    const night = s.followDark && dark && id !== 'quiet'
    return { bg: night ? NIGHT.bg : t.bg, text: night ? NIGHT.text : t.text, font: FONT_STACKS[t.font], weight: t.weight }
  }
</script>

<button class="outside" aria-label="Close themes and settings" onclick={onclose}></button>
<div class="sheet" role="dialog" aria-label="Themes and settings" transition:fly={{ y: 200, duration: 180 }}>
  <div class="head">
    <h2>Themes and settings</h2>
    <button class="x" aria-label="Close" onclick={onclose}><Icon name="close" size={14} stroke={2.6} /></button>
  </div>

  {#if pdf}
    <div class="seg" role="group" aria-label="Fit">
      <button aria-pressed={s.pdfZoom === 'fit-page'} onclick={() => set({ pdfZoom: 'fit-page' })}>Fit page</button>
      <button aria-pressed={s.pdfZoom === 'fit-width'} onclick={() => set({ pdfZoom: 'fit-width' })}>Fit width</button>
    </div>
  {:else}
    <div class="row2">
      <div class="sizes">
        <button aria-label="Smaller text" onclick={() => set({ size: Math.max(12, s.size - 2) })} disabled={s.size <= 12}>A</button>
        <span class="div"></span>
        <button class="big" aria-label="Larger text" onclick={() => set({ size: Math.min(40, s.size + 2) })} disabled={s.size >= 40}>A</button>
      </div>
      <button
        class="mode"
        aria-label="Toggle pages or scrolling"
        onclick={() => set({ mode: s.mode === 'paged' ? 'scroll' : 'paged' })}>{s.mode === 'paged' ? 'Pages' : 'Scroll'}</button>
    </div>
  {/if}

  <label class="bright">
    <span class="sr-only">Brightness</span>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle></svg>
    <input
      type="range"
      min="0"
      max="100"
      step="1"
      value={s.brightness ?? 100}
      oninput={(e) => set({ brightness: +e.currentTarget.value })} />
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg>
  </label>

  {#if !pdf}
    <div class="tiles">
      {#each themeIds as id (id)}
        {@const t = tile(id)}
        <button
          class="tile"
          aria-pressed={s.theme === id}
          style:background={t.bg}
          style:color={t.text}
          onclick={() => set({ theme: id })}>
          <span class="aa" style:font-family={t.font} style:font-weight={t.weight}>Aa</span>
          <span class="tl">{PAGE_THEMES[id].label}</span>
        </button>
      {/each}
    </div>
  {/if}

  <button class="custom" aria-expanded={custom} onclick={() => (custom = !custom)}>
    <Icon name="sliders" size={16} />{custom ? 'Hide options' : 'Customize'}
  </button>

  {#if custom}
    <div class="opts">
      {#if pdf}
        {@render sw('Invert pages in dark mode', s.pdfInvert, () => set({ pdfInvert: !s.pdfInvert }))}
      {:else}
        <label class="opt">
          <span>Font</span>
          <select value={s.font} onchange={(e) => set({ font: e.currentTarget.value as FontId })}>
            <option value="theme">Theme default</option>
            <option value="literata">Literata</option>
            <option value="merriweather">Merriweather</option>
            <option value="atkinson">Atkinson Hyperlegible</option>
            <option value="system">System</option>
            <option value="publisher">Publisher's font</option>
          </select>
        </label>
        {@render sw('Bold text', s.bold, () => set({ bold: !s.bold }))}
        {@render sw('Justify text', s.justify, () => set({ justify: !s.justify }))}
        {@render sw('Dark pages in dark mode', s.followDark, () => set({ followDark: !s.followDark }))}
        {@render step('Line spacing', lineNames[s.leading], 'Less line spacing', 'More line spacing',
          () => set({ leading: Math.max(0, s.leading - 1) }), () => set({ leading: Math.min(3, s.leading + 1) }))}
        {@render step('Margins', marginNames[s.margin], 'Narrower margins', 'Wider margins',
          () => set({ margin: Math.max(0, s.margin - 1) }), () => set({ margin: Math.min(2, s.margin + 1) }))}
      {/if}
      {@render sw('Page turn animation', s.animate, () => set({ animate: !s.animate }))}
      {@render sw('Turn pages with volume keys', s.volumeKeys, () => set({ volumeKeys: !s.volumeKeys }))}
      <button class="reset" onclick={() => reading.reset()}>Reset to defaults</button>
    </div>
  {/if}
</div>

{#snippet sw(label: string, on: boolean, toggle: () => void)}
  <div class="opt">
    <span>{label}</span>
    <button class="switch" role="switch" aria-checked={on} aria-label={label} onclick={toggle}><span></span></button>
  </div>
{/snippet}

{#snippet step(label: string, value: string, down: string, up: string, onDown: () => void, onUp: () => void)}
  <div class="opt">
    <span>{label}</span>
    <span class="stepper">
      <button aria-label={down} onclick={onDown}>−</button>
      <span class="val">{value}</span>
      <button aria-label={up} onclick={onUp}>+</button>
    </span>
  </div>
{/snippet}

<style>
  .outside {
    position: fixed;
    inset: 0;
    border: none;
    padding: 0;
    background: transparent;
    z-index: 20;
  }
  .sheet {
    position: fixed;
    left: calc(8px + var(--safe-left));
    right: calc(8px + var(--safe-right));
    bottom: calc(8px + var(--safe-bottom));
    z-index: 21;
    max-height: min(560px, 75vh);
    max-width: 560px;
    margin: 0 auto;
    overflow-y: auto;
    border-radius: 18px;
    background: var(--ui-surface);
    color: var(--ui-text);
    padding: 12px 16px 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    box-shadow: 0 8px 36px rgba(0, 0, 0, 0.25);
  }
  .sheet > :global(*) {
    flex-shrink: 0;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
    font-size: 17px;
    font-weight: 700;
  }
  .x {
    width: 32px;
    height: 32px;
    border-radius: 16px;
    border: none;
    background: var(--ui-chip);
    color: var(--ui-text);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .row2 {
    display: flex;
    gap: 8px;
  }
  .sizes {
    flex: 1;
    display: flex;
    height: 44px;
    border-radius: 10px;
    background: var(--ui-chip);
    overflow: hidden;
  }
  .sizes button {
    flex: 1;
    border: none;
    background: transparent;
    color: var(--ui-text);
    font-family: var(--font-book);
    font-size: 14px;
  }
  .sizes button.big {
    font-size: 22px;
  }
  .sizes button:disabled {
    opacity: 0.35;
  }
  .div {
    width: 1px;
    margin: 10px 0;
    background: var(--ui-line);
  }
  .mode {
    width: 88px;
    height: 44px;
    border-radius: 10px;
    border: none;
    background: var(--ui-chip);
    color: var(--ui-text);
    font-size: 13px;
  }
  .seg {
    display: flex;
    height: 44px;
    border-radius: 10px;
    background: var(--ui-chip);
    padding: 3px;
    gap: 3px;
  }
  .seg button {
    flex: 1;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--ui-text);
    font-size: 14px;
  }
  .seg button[aria-pressed='true'] {
    background: var(--ui-surface);
    font-weight: 600;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
  }
  .bright {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--ui-muted);
  }
  .bright input {
    flex: 1;
    height: 28px;
    margin: 0;
    accent-color: var(--ui-accent);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .tile {
    height: 68px;
    border-radius: 12px;
    border: 2px solid var(--ui-line);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
  }
  .tile[aria-pressed='true'] {
    border-color: var(--ui-accent);
  }
  .aa {
    font-size: 22px;
    line-height: 1;
  }
  .tl {
    font-size: 12px;
    font-weight: 500;
  }
  .custom {
    height: 44px;
    border-radius: 10px;
    border: none;
    background: var(--ui-chip);
    color: var(--ui-text);
    font-size: 14px;
    font-weight: 500;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }
  .opts {
    display: flex;
    flex-direction: column;
    border-radius: 12px;
    background: var(--ui-chip);
    padding: 0 12px;
  }
  .opt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 46px;
    font-size: 14px;
    border-bottom: 1px solid var(--ui-line);
  }
  select {
    font-size: 14px;
    border: none;
    background: transparent;
    color: var(--ui-text);
    text-align: right;
  }
  .switch {
    width: 46px;
    height: 28px;
    border-radius: 14px;
    border: none;
    padding: 3px;
    background: var(--ui-line);
    display: flex;
    justify-content: flex-start;
    flex-shrink: 0;
  }
  .switch[aria-checked='true'] {
    background: var(--ui-accent);
    justify-content: flex-end;
  }
  .switch span {
    width: 22px;
    height: 22px;
    border-radius: 11px;
    background: #fff;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  }
  .stepper {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .stepper button {
    width: 36px;
    height: 36px;
    border: none;
    background: transparent;
    color: var(--ui-text);
    font-size: 18px;
  }
  .val {
    width: 64px;
    text-align: center;
    font-size: 13px;
    color: var(--ui-muted);
  }
  .reset {
    min-height: 46px;
    border: none;
    background: transparent;
    color: var(--ui-accent);
    font-size: 14px;
    text-align: left;
    padding: 0;
  }
</style>
