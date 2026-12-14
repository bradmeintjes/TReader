<script lang="ts">
  import { onMount } from 'svelte'
  import { nav } from './lib/nav.svelte'
  import { appSettings } from './lib/settings.svelte'
  import { applyTheme } from './lib/theme'
  import { onBackButton, setSystemBars, watchSystemDark } from './lib/platform'
  import Library from './screens/Library.svelte'
  import Downloads from './screens/Downloads.svelte'
  import Settings from './screens/Settings.svelte'
  import Toast from './components/Toast.svelte'
  import { library } from './lib/library.svelte'

  let ready = $state(false)

  onMount(() => {
    watchSystemDark((d) => (appSettings.systemDark = d))
    onBackButton(() => nav.back())
    void Promise.all([appSettings.load(), library.load()]).then(() => {
      ready = true
      void library.seedDemoBooksOnce()
    })
  })

  $effect(() => {
    const mode = appSettings.theme
    applyTheme(mode)
    void setSystemBars(mode)
  })
</script>

{#if ready}
  <div class="app" data-screen={nav.current.name}>
    {#if nav.current.name === 'library'}
      <Library />
    {:else if nav.current.name === 'downloads'}
      <Downloads />
    {:else if nav.current.name === 'settings'}
      <Settings />
    {/if}
  </div>
  <Toast />
{/if}

<style>
  .app {
    position: relative;
    height: 100%;
    overflow: hidden;
    background: var(--ui-bg);
    color: var(--ui-text);
  }
</style>
