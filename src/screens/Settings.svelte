<script lang="ts">
  import { onMount } from 'svelte'
  import ScreenHeader from '../components/ScreenHeader.svelte'
  import { appSettings, darkModeLabel } from '../lib/settings.svelte'
  import { appInfo, type AppInfo } from '../lib/platform'
  import { library } from '../lib/library.svelte'
  import { toast } from '../lib/toast.svelte'
  import BottomSheet from '../components/BottomSheet.svelte'
  import { lastBackupLabel } from '../lib/backup'
  import { nav } from '../lib/nav.svelte'
  import { isNative } from '../lib/platform'
  import { restoreMessage, storage } from '../lib/storage.svelte'
  import { DOWNLOAD_MB, dictionary } from '../lib/dictionary/dictionary.svelte'
  import { PALETTES, PALETTE_IDS, PALETTE_LABELS, type PaletteId } from '../lib/theme'

  const pickPalette = (id: PaletteId) => {
    void appSettings.setPalette(id)
    paletteSheet = false
  }

  let folderSheet = $state(false)
  let dictSheet = $state(false)

  function dictionaryRow() {
    if (dictionary.state === 'ready') dictSheet = true
    else if (dictionary.state === 'none') void dictionary.install().then(() => {
      if (dictionary.error) toast.show(dictionary.error)
      else if (dictionary.state === 'ready') toast.show('Dictionary ready.')
    })
  }

  const dictValue = $derived(
    dictionary.state === 'ready'
      ? `${Math.round(dictionary.bytes / 1_000_000)} MB`
      : dictionary.state === 'downloading'
        ? `${Math.round(dictionary.progress * 100)}%`
        : dictionary.state === 'none'
          ? 'Download'
          : '',
  )
  let paletteSheet = $state(false)

  async function attempt(work: () => Promise<void>) {
    try {
      await work()
    } catch (e) {
      toast.show(e instanceof Error && e.message ? e.message : 'Something went wrong.')
    }
  }

  function bookFolder() {
    if (!isNative) return toast.show('Book folders need the Android app.')
    if (storage.folder) folderSheet = true
    else void pickFolder()
  }

  const pickFolder = () =>
    attempt(async () => {
      folderSheet = false
      if (await storage.changeFolder()) toast.show(`Books are now in ${storage.folder}.`)
    })

  const useAppStorage = () =>
    attempt(async () => {
      folderSheet = false
      await storage.useAppStorage()
      toast.show('Books are now in app storage.')
    })

  const backup = () =>
    attempt(async () => {
      if (await storage.backup()) toast.show('Backup saved.')
    })

  const restore = () =>
    attempt(async () => {
      const s = await storage.restore()
      if (s) toast.show(restoreMessage(s))
    })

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
    void dictionary.refresh()
  })
</script>

<div class="screen settings">
  <ScreenHeader title="Settings" />

  <section>
    <h2>APPEARANCE</h2>
    <div class="card-list">
      <button class="row" onclick={() => (paletteSheet = true)}>
        <span class="labels">
          <span class="label">Colour theme</span>
          <span class="sub">Accent colours for the app</span>
        </span>
        <span class="value" data-testid="palette-value">{PALETTE_LABELS[appSettings.palette]}</span>
      </button>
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
      <button class="row" onclick={bookFolder} disabled={!!storage.busy}>
        <span class="labels">
          <span class="label">Book folder</span>
          <span class="sub" data-testid="book-folder">{storage.folder ?? 'App storage'}</span>
        </span>
        <span class="value">{storage.busy === 'folder' ? 'Moving…' : 'Change'}</span>
      </button>
      <button class="row divided" onclick={backup} disabled={!!storage.busy}>
        <span class="labels">
          <span class="label">Back up library</span>
          <span class="sub">Books, progress and settings in one file</span>
        </span>
        <span class="value">{storage.busy === 'backup' ? 'Saving…' : 'Export'}</span>
      </button>
      <button class="row divided" onclick={restore} disabled={!!storage.busy}>
        <span class="labels">
          <span class="label">Restore from backup</span>
          <span class="sub" data-testid="last-backup">{lastBackupLabel(storage.lastBackupAt)}</span>
        </span>
        <span class="value">{storage.busy === 'restore' ? 'Restoring…' : 'Import'}</span>
      </button>
      <button class="row divided" onclick={() => nav.go({ name: 'stats' })}>
        <span class="labels">
          <span class="label">Reading stats</span>
          <span class="sub">Time per day, streak and books, kept on your phone</span>
        </span>
        <span class="value">›</span>
      </button>
      <button class="row divided" onclick={dictionaryRow} disabled={dictionary.state === 'downloading'}>
        <span class="labels">
          <span class="label">Dictionary</span>
          <span class="sub">
            {dictionary.state === 'ready' ? 'For Look up, works offline' : `For Look up, about ${DOWNLOAD_MB} MB once`}
          </span>
        </span>
        <span class="value" data-testid="dictionary-value">{dictValue}</span>
      </button>
      <button class="row divided" onclick={addDemo} disabled={addingDemo}>
        <span class="labels">
          <span class="label">Demo books</span>
          <span class="sub">Pride and Prejudice and The Tell-Tale Heart</span>
        </span>
        <span class="value">{addingDemo ? 'Adding…' : 'Add'}</span>
      </button>
    </div>
  </section>

  <section>
    <h2>DOWNLOADS</h2>
    <div class="card-list">
      <button
        class="row"
        role="switch"
        aria-checked={storage.keepSharing}
        onclick={() => storage.setKeepSharing(!storage.keepSharing)}>
        <span class="labels">
          <span class="label">Keep sharing after download</span>
          <span class="sub">Seed finished torrents while the app is open</span>
        </span>
        <span class="value" class:quiet={!storage.keepSharing}>{storage.keepSharing ? 'On' : 'Off'}</span>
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

{#if paletteSheet}
  <BottomSheet label="Colour theme" onclose={() => (paletteSheet = false)}>
    {#each PALETTE_IDS as id (id)}
      {@const p = PALETTES[id][appSettings.theme]}
      <button class="item palette" aria-pressed={appSettings.palette === id} onclick={() => pickPalette(id)}>
        <span class="swatch" style:background={p.hero} aria-hidden="true">
          <span style:background={p.accent}></span>
          <span style:background={p.heroLabel}></span>
        </span>
        {PALETTE_LABELS[id]}
      </button>
    {/each}
  </BottomSheet>
{/if}

{#if folderSheet}
  <BottomSheet label="Book folder" onclose={() => (folderSheet = false)}>
    <button class="item" onclick={pickFolder}>Choose another folder</button>
    <button class="item" onclick={useAppStorage}>Use app storage</button>
  </BottomSheet>
{/if}

{#if dictSheet}
  <BottomSheet label="Dictionary options" onclose={() => (dictSheet = false)}>
    <button
      class="item danger"
      onclick={() => {
        dictSheet = false
        void dictionary.remove().then(() => toast.show('Dictionary removed.'))
      }}>Remove dictionary</button>
  </BottomSheet>
{/if}

<style>
  .item.danger {
    color: var(--ui-err);
  }
  .palette {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .palette[aria-pressed='true'] {
    background: var(--ui-chip);
    font-weight: 700;
  }
  .swatch {
    width: 34px;
    height: 34px;
    border-radius: 17px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    flex-shrink: 0;
  }
  .swatch span {
    width: 8px;
    height: 8px;
    border-radius: 4px;
  }
  .item {
    height: 52px;
    padding: 0 10px;
    border: none;
    border-radius: 12px;
    background: transparent;
    color: var(--ui-text);
    font-size: 15px;
    font-weight: 500;
    text-align: left;
  }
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
