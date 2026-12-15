<script lang="ts">
  import BottomSheet from './BottomSheet.svelte'
  import Icon from './Icon.svelte'
  import { appSettings } from '../lib/settings.svelte'
  import { SORT_KEYS, SORT_LABELS } from '../lib/shelf'

  let { onclose }: { onclose: () => void } = $props()
  let prefs = $derived(appSettings.shelf)
</script>

<BottomSheet label="Sort by" {onclose}>
  <h2>Sort by</h2>
  <div class="options" role="radiogroup" aria-label="Sort by">
    {#each SORT_KEYS as key (key)}
      <button
        class="option"
        role="radio"
        aria-checked={prefs.sort === key}
        onclick={() => {
          void appSettings.setShelf({ sort: key })
          onclose()
        }}>
        {SORT_LABELS[key]}
        {#if prefs.sort === key}<span class="tick"><Icon name="tick" size={18} stroke={2.4} /></span>{/if}
      </button>
    {/each}
  </div>
  <div class="toggles">
    {@render toggle('Group series', 'Books in a series stack as one cover', prefs.groupSeries, () =>
      appSettings.setShelf({ groupSeries: !prefs.groupSeries }),
    )}
    {@render toggle('Hide finished', 'Finished books stay under a filter', prefs.hideFinished, () =>
      appSettings.setShelf({ hideFinished: !prefs.hideFinished }),
    )}
  </div>
</BottomSheet>

{#snippet toggle(label: string, sub: string, on: boolean, flip: () => void)}
  <button class="toggle" role="switch" aria-checked={on} aria-label={label} onclick={flip}>
    <span class="labels">
      <span class="label">{label}</span>
      <span class="sub">{sub}</span>
    </span>
    <span class="switch" aria-hidden="true"><span></span></span>
  </button>
{/snippet}

<style>
  h2 {
    margin: 0 4px 6px;
    font-size: 17px;
    font-weight: 700;
  }
  .options {
    display: flex;
    flex-direction: column;
  }
  .option {
    height: 49px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 6px;
    border: none;
    border-bottom: 1px solid var(--ui-line);
    background: transparent;
    color: var(--ui-text);
    font-size: 15px;
    text-align: left;
  }
  .option[aria-checked='true'] {
    color: var(--ui-accent);
    font-weight: 600;
  }
  .tick {
    display: flex;
  }
  .toggles {
    display: flex;
    flex-direction: column;
    padding-top: 6px;
  }
  .toggle {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 6px;
    border: none;
    background: transparent;
    color: var(--ui-text);
    text-align: left;
  }
  .labels {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .label {
    font-size: 15px;
    font-weight: 600;
  }
  .sub {
    font-size: 12px;
    color: var(--ui-muted);
  }
  .switch {
    width: 46px;
    height: 28px;
    border-radius: 14px;
    padding: 3px;
    background: var(--ui-line);
    display: flex;
    justify-content: flex-start;
    flex-shrink: 0;
  }
  .toggle[aria-checked='true'] .switch {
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
</style>
