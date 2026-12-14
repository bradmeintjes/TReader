<script lang="ts">
  import { onMount } from 'svelte'
  import ScreenHeader from '../components/ScreenHeader.svelte'
  import { appSettings, darkModeLabel } from '../lib/settings.svelte'
  import { appInfo, type AppInfo } from '../lib/platform'
  import { library } from '../lib/library.svelte'
  import { toast } from '../lib/toast.svelte'

  let addingDemo = $state(false)
  async function addDemo() {
    addingDemo = true
    try {
      await library.addDemoBooks()
      toast.show('Demo books are in your library.')
    } finally {
      addingDemo = false
    }
  }

  let info = $state<AppInfo | null>(null)
  onMount(() => {
    void appInfo().then((i) => (info = i))
  })
</script>

<div class="screen settings">
  <ScreenHeader title="Settings" />

  <section>
    <h2>APPEARANCE</h2>
    <div class="card-list">
      <div class="row">
        <span class="labels">
          <span class="label">Colour theme</span>
          <span class="sub">Accent colours for the app</span>
        </span>
        <span class="value">Forest</span>
      </div>
      <button class="row divided" onclick={() => appSettings.cycleDarkMode()}>
        <span class="labels">
          <span class="label">Dark mode</span>
          <span class="sub">Library and menus</span>
        </span>
        <span class="value" data-testid="dark-mode-value">{darkModeLabel(appSettings.darkMode)}</span>
      </button>
    </div>
  </section>

  <section>
    <h2>LIBRARY</h2>
    <div class="card-list">
      <button class="row" onclick={addDemo} disabled={addingDemo}>
        <span class="labels">
          <span class="label">Demo books</span>
          <span class="sub">Pride and Prejudice and The Tell-Tale Heart</span>
        </span>
        <span class="value">{addingDemo ? 'Adding…' : 'Add'}</span>
      </button>
    </div>
  </section>

  <section>
    <h2>ABOUT</h2>
    <div class="card-list">
      <div class="row">
        <span class="labels">
          <span class="label">TReader {info?.version ?? ''}</span>
          <span class="sub">Updates arrive through Obtainium</span>
        </span>
        <span class="value quiet">{info && info.build !== 'web' ? `Build ${info.build}` : ''}</span>
      </div>
    </div>
  </section>
</div>

<style>
  .settings {
    gap: 18px;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  h2 {
    margin: 0;
    padding: 0 4px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--ui-muted);
  }
  .row {
    width: 100%;
    min-height: 56px;
    padding: 10px 16px;
    border: none;
    background: transparent;
    color: var(--ui-text);
    display: flex;
    align-items: center;
    gap: 12px;
    text-align: left;
  }
  .divided {
    border-top: 1px solid var(--ui-line);
  }
  .labels {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .label {
    font-size: 15px;
    font-weight: 500;
  }
  .sub {
    font-size: 12px;
    color: var(--ui-muted);
  }
  .value {
    font-size: 14px;
    font-weight: 600;
    color: var(--ui-accent);
  }
  .value.quiet {
    color: var(--ui-muted);
  }
</style>
