<script lang="ts">
  import { fly } from 'svelte/transition'
  import { toast } from '../lib/toast.svelte'
</script>

{#if toast.text}
  <div class="toast" role="status" transition:fly={{ y: 20, duration: 150 }}>{toast.text}</div>
{/if}

<style>
  .toast {
    position: fixed;
    left: 16px;
    right: 16px;
    bottom: calc(96px + var(--safe-bottom));
    z-index: 40;
    margin: 0 auto;
    max-width: 420px;
    padding: 12px 16px;
    border-radius: 12px;
    background: var(--ui-text);
    color: var(--ui-bg);
    font-size: 14px;
    box-shadow: 0 6px 20px var(--ui-shadow);
  }
</style>
