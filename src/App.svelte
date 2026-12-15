<script lang="ts">
  import { onMount } from 'svelte'
  import { controls } from './lib/controls'
  import { nav } from './lib/nav.svelte'
  import { appSettings } from './lib/settings.svelte'
  import { applyTheme } from './lib/theme'
  import { onBackButton, setSystemBars, watchSystemDark } from './lib/platform'
  import Library from './screens/Library.svelte'
  import Downloads from './screens/Downloads.svelte'
  import Settings from './screens/Settings.svelte'
  import Reader from './screens/Reader.svelte'
  import Series from './screens/Series.svelte'
  import EditDetails from './screens/EditDetails.svelte'
  import Stats from './screens/Stats.svelte'
  import { reading } from './lib/reading.svelte'
  import { downloads } from './lib/downloads.svelte'
  import { initIncoming } from './lib/incoming'
  import Toast from './components/Toast.svelte'
  import LinkPrompt from './components/LinkPrompt.svelte'
  import { promptForLinks } from './lib/links-prompt.svelte'
  import { library } from './lib/library.svelte'
  import { storage } from './lib/storage.svelte'

  let ready = $state(false)

  onMount(() => {
    promptForLinks(document)
    watchSystemDark((d) => (appSettings.systemDark = d))
    onBackButton(() => nav.back())
    void Promise.all([appSettings.load(), library.load(), reading.load(), storage.load()]).then(() => {
      ready = true
      // Let the splash screen go once the first screen has painted.
      requestAnimationFrame(() => requestAnimationFrame(() => void controls.appReady()))
      // Older books learn their series and summary in the background.
      void library.seedDemoBooksOnce().then(() => library.backfill())
      void downloads.init()
      void initIncoming()
    })
  })

  $effect(() => {
    const mode = appSettings.theme
    applyTheme(mode, appSettings.palette)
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
    {:else if nav.current.name === 'series'}
      <Series series={nav.current.series} />
    {:else if nav.current.name === 'stats'}
      <Stats />
    {:else if nav.current.name === 'edit'}
      {#key nav.current.bookId}
        <EditDetails bookId={nav.current.bookId} />
      {/key}
    {:else if nav.current.name === 'reader'}
      {#key nav.current.bookId}
        <Reader bookId={nav.current.bookId} />
      {/key}
    {/if}
  </div>
  <LinkPrompt />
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
