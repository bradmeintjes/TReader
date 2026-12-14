<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'
  import { nav } from '../lib/nav.svelte'

  let { title, actions }: { title: string; actions?: Snippet } = $props()
</script>

<header>
  <button class="back" aria-label="Back to library" onclick={() => nav.back()}>
    <Icon name="back" size={22} />
  </button>
  <h1>{title}</h1>
  {#if actions}{@render actions()}{/if}
</header>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 48px;
  }
  .back {
    width: 44px;
    height: 44px;
    margin-left: -8px;
    border: none;
    background: transparent;
    color: var(--ui-text);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  h1 {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    flex: 1;
  }
</style>
