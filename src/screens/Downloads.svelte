<script lang="ts">
  import { finishedNote, torrentNote } from '../lib/links'
  import AddSheet from '../components/AddSheet.svelte'
  import Icon from '../components/Icon.svelte'
  import ScreenHeader from '../components/ScreenHeader.svelte'
  import { downloads } from '../lib/downloads.svelte'
  import { chooseFiles } from '../lib/picker'

  let adding = $state(false)

  const note = (d: (typeof downloads.items)[number]) => {
    if (d.status === 'failed') return d.error ?? 'Download failed'
    const pct = d.status === 'queued' || d.progress === 0 ? null : `${Math.round(d.progress * 100)}%`
    if (d.kind !== 'magnet') return pct ?? 'Starting…'
    return torrentNote(d.books, downloads.inLibrary(d), pct)
  }
</script>

<div class="screen downloads">
  <ScreenHeader title="Downloads">
    {#snippet actions()}
      <button class="add" aria-label="Add a link" onclick={() => (adding = true)}>
        <Icon name="plus" size={20} stroke={2.4} />
      </button>
    {/snippet}
  </ScreenHeader>

  {#if downloads.active.length}
    <div class="card-list">
      {#each downloads.active as d, i (d.id)}
        <div class="row" class:divided={i > 0} data-testid="download-row">
          <div class="main">
            <span class="title">{d.title}</span>
            {#if d.status === 'running' && d.progress > 0}
              <div class="bar"><div style:width="{d.progress * 100}%"></div></div>
            {/if}
            <span class="note" class:err={d.status === 'failed'}>{note(d)}</span>
          </div>
          {#if d.status === 'failed' && d.error !== 'No valid book file'}
            <button class="icon retry" aria-label="Retry" onclick={() => downloads.retry(d.id)}>
              <Icon name="retry" size={18} />
            </button>
          {/if}
          <button class="icon" aria-label="Remove" onclick={() => downloads.remove(d.id)}>
            <Icon name="close" size={18} />
          </button>
        </div>
      {/each}
    </div>
  {:else if !downloads.finished.length}
    <p class="empty muted">Nothing downloading.</p>
  {/if}

  {#if downloads.finished.length}
    <h2>FINISHED</h2>
    <div class="card-list">
      {#each downloads.finished as d, i (d.id)}
        {@const have = downloads.inLibrary(d)}
        <div class="row" class:divided={i > 0} data-testid="finished-row">
          <div class="main">
            <span class="title">{d.title}</span>
            <span class="note">{finishedNote(d.books ?? d.delivered?.length ?? 0, have)}</span>
          </div>
          <button class="icon retry" aria-label="Sync {d.title}" onclick={() => downloads.sync(d.id)}>
            <Icon name="sync" size={18} />
          </button>
          <button class="icon" aria-label="Forget {d.title}" onclick={() => downloads.remove(d.id)}>
            <Icon name="close" size={18} />
          </button>
        </div>
      {/each}
    </div>
  {/if}
</div>

{#if adding}
  <AddSheet
    onclose={() => (adding = false)}
    onchoosefiles={() => {
      adding = false
      void chooseFiles()
    }}
    ondownload={() => (adding = false)} />
{/if}

<style>
  .downloads {
    gap: 12px;
  }
  .add {
    width: 44px;
    height: 44px;
    border-radius: 22px;
    border: none;
    background: var(--ui-accent);
    color: var(--ui-accent-text);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 8px 12px 16px;
  }
  .divided {
    border-top: 1px solid var(--ui-line);
  }
  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .title {
    font-size: 15px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bar {
    height: 3px;
    border-radius: 2px;
    background: var(--ui-chip);
  }
  .bar div {
    height: 3px;
    border-radius: 2px;
    background: var(--ui-accent);
  }
  .note {
    font-size: 13px;
    color: var(--ui-muted);
  }
  .note.err {
    color: var(--ui-err);
  }
  .icon {
    width: 40px;
    height: 40px;
    border-radius: 20px;
    border: none;
    background: transparent;
    color: var(--ui-muted);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .icon.retry {
    background: var(--ui-chip);
    color: var(--ui-text);
  }
  h2 {
    margin: 12px 0 0;
    padding: 0 4px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--ui-muted);
  }
  .empty {
    margin: 40px 0 0;
    text-align: center;
    font-size: 14px;
  }
</style>
