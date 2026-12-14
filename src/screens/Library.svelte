<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import { nav } from '../lib/nav.svelte'

  let query = $state('')
  // Downloads needing attention (failed items). Wired up in the downloads milestone.
  let attention = $state(0)
</script>

<div class="screen library">
  <h1 class="sr-only">Library</h1>
  <div class="top">
    <label class="search">
      <Icon name="search" size={18} />
      <span class="sr-only">Search library</span>
      <input type="search" placeholder="Search" bind:value={query} />
    </label>
    <button class="round" aria-label="Downloads" onclick={() => nav.go({ name: 'downloads' })}>
      <Icon name="download" />
      {#if attention > 0}<span class="badge" aria-hidden="true">{attention}</span>{/if}
    </button>
    <button class="round" aria-label="Settings" onclick={() => nav.go({ name: 'settings' })}>
      <Icon name="gear" />
    </button>
  </div>

  <p class="empty muted">No books yet.</p>
</div>

<style>
  .library {
    padding-top: calc(18px + var(--safe-top));
    padding-left: calc(20px + var(--safe-left));
    padding-right: calc(20px + var(--safe-right));
    padding-bottom: calc(100px + var(--safe-bottom));
    gap: 18px;
  }
  .top {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .search {
    flex: 1;
    min-width: 0;
    height: 44px;
    border-radius: 22px;
    background: var(--ui-chip);
    color: var(--ui-muted);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 14px;
  }
  .search input {
    flex: 1;
    min-width: 0;
    border: none;
    background: transparent;
    font-size: 15px;
    color: var(--ui-text);
    outline: none;
  }
  .search input::placeholder {
    color: var(--ui-muted);
  }
  .round {
    position: relative;
    width: 44px;
    height: 44px;
    border-radius: 22px;
    border: none;
    background: var(--ui-chip);
    color: var(--ui-text);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .badge {
    position: absolute;
    top: 4px;
    right: 3px;
    min-width: 16px;
    height: 16px;
    border-radius: 8px;
    background: var(--ui-badge);
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 0 0 2px var(--ui-bg);
  }
  .empty {
    margin: 40px 0 0;
    text-align: center;
    font-size: 14px;
  }
</style>
