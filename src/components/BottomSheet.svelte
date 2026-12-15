<script lang="ts">
  import type { Snippet } from 'svelte'
  import { onMount } from 'svelte'
  import { fade, fly } from 'svelte/transition'
  import { nav } from '../lib/nav.svelte'

  let { label, onclose, children }: { label: string; onclose: () => void; children: Snippet } = $props()

  onMount(() => nav.pushOverlay(() => onclose()))

  // Only a tap that starts on the scrim closes the sheet. The finger that long-pressed a
  // book to open this sheet lifts over the scrim, and that must not close it again.
  let pressed = false
  const closeFromScrim = (e: MouseEvent) => {
    if (pressed || e.detail === 0) onclose()
    pressed = false
  }
</script>

<button
  class="scrim"
  aria-label="Close"
  onpointerdown={() => (pressed = true)}
  onclick={closeFromScrim}
  transition:fade={{ duration: 150 }}
  onoutrostart={(e) => (e.currentTarget.style.pointerEvents = 'none')}
  onintrostart={(e) => (e.currentTarget.style.pointerEvents = '')}></button>
<div
  class="sheet"
  role="dialog"
  aria-label={label}
  transition:fly={{ y: 300, duration: 200 }}
  onoutrostart={(e) => (e.currentTarget.style.pointerEvents = 'none')}
  onintrostart={(e) => (e.currentTarget.style.pointerEvents = '')}>
  <span class="handle" aria-hidden="true"></span>
  {@render children()}
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    border: none;
    padding: 0;
    background: rgba(0, 0, 0, 0.35);
    z-index: 20;
  }
  .sheet {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 21;
    border-radius: 22px 22px 0 0;
    background: var(--ui-surface);
    color: var(--ui-text);
    padding: 10px 12px calc(20px + var(--safe-bottom));
    display: flex;
    flex-direction: column;
    box-shadow: 0 -8px 30px rgba(0, 0, 0, 0.2);
    max-height: 90%;
    overflow-y: auto;
  }
  .handle {
    width: 36px;
    height: 4px;
    border-radius: 2px;
    background: var(--ui-line);
    align-self: center;
    margin-bottom: 12px;
    flex-shrink: 0;
  }
</style>
