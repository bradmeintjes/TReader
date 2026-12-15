<script lang="ts">
  import BottomSheet from './BottomSheet.svelte'
  import { linkPrompt } from '../lib/links-prompt.svelte'
</script>

{#if linkPrompt.url}
  <BottomSheet label="Open link?" onclose={() => linkPrompt.cancel()}>
    <div class="body">
      <h2>Open link?</h2>
      <p class="url">{linkPrompt.url}</p>
      <div class="actions">
        <button class="cancel" onclick={() => linkPrompt.cancel()}>Cancel</button>
        <button class="open" onclick={() => linkPrompt.open()}>Open</button>
      </div>
    </div>
  </BottomSheet>
{/if}

<style>
  .body {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 4px 8px 8px;
  }
  h2 {
    margin: 0;
    font-size: 17px;
  }
  .url {
    margin: 0;
    font-size: 13px;
    color: var(--ui-muted);
    word-break: break-all;
  }
  .actions {
    display: flex;
    gap: 10px;
    margin-top: 6px;
  }
  .actions button {
    flex: 1;
    height: 46px;
    border: none;
    border-radius: 12px;
    font: inherit;
    font-size: 15px;
    font-weight: 600;
  }
  .cancel {
    background: var(--ui-chip);
    color: var(--ui-text);
  }
  .open {
    background: var(--ui-accent);
    color: var(--ui-accent-text);
  }
</style>
