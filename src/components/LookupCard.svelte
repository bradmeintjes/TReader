<script lang="ts">
  import { onMount } from 'svelte'
  import BottomSheet from './BottomSheet.svelte'
  import Icon from './Icon.svelte'
  import { DOWNLOAD_MB, dictionary } from '../lib/dictionary/dictionary.svelte'
  import { POS_LABEL, type Entry } from '../lib/dictionary/wordnet'
  import { linkPrompt } from '../lib/links-prompt.svelte'

  let {
    word,
    onhighlight,
    onsearch,
    onclose,
  }: {
    word: string
    onhighlight: () => void
    onsearch: () => void
    onclose: () => void
  } = $props()

  let entries = $state<Entry[] | null>(null)
  let failed = $state(false)

  async function load() {
    entries = null
    failed = false
    try {
      entries = await dictionary.lookup(word)
    } catch (e) {
      console.warn('lookup failed', e)
      failed = true
    }
  }

  onMount(() => {
    void dictionary.refresh()
  })

  $effect(() => {
    if (dictionary.state === 'ready') void load()
  })

  const wikipedia = () =>
    linkPrompt.ask(`https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(word)}`)
</script>

<BottomSheet label="Dictionary" floating scrim={false} {onclose}>
  <div class="body">
    <h2 class="word">{entries?.[0]?.lemma ?? word}</h2>
    {#if dictionary.state === 'ready'}
      {#if failed}
        <p class="muted">Couldn't read the dictionary.</p>
      {:else if entries === null}
        <p class="muted">Looking up…</p>
      {:else if entries.length === 0}
        <p class="muted">No entry for “{word}”.</p>
      {:else}
        <div class="entries" data-testid="definitions">
          {#each entries.slice(0, 2) as e (e.pos + e.lemma)}
            <section>
              <p class="pos">{POS_LABEL[e.pos]}{e.lemma !== entries[0].lemma ? ` · ${e.lemma}` : ''}</p>
              <ol>
                {#each e.senses.slice(0, 3) as s, i (i)}
                  <li>
                    {s.definition}{#if s.examples[0]}{" "}<span class="ex">“{s.examples[0]}”</span>{/if}
                  </li>
                {/each}
              </ol>
            </section>
          {/each}
        </div>
      {/if}
      <p class="source">Offline dictionary · WordNet 3.1</p>
    {:else if dictionary.state === 'downloading'}
      <p class="muted">Downloading the dictionary… {Math.round(dictionary.progress * 100)}%</p>
      <div
        class="bar"
        role="progressbar"
        aria-label="Dictionary download"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(dictionary.progress * 100)}>
        <span style:width="{dictionary.progress * 100}%"></span>
      </div>
    {:else if dictionary.state === 'none'}
      <p class="offer">
        Look up words without a connection. The dictionary downloads once, about {DOWNLOAD_MB} MB.
      </p>
      {#if dictionary.error}<p class="err">{dictionary.error}</p>{/if}
      <button class="primary" onclick={() => dictionary.install()}>
        <Icon name="download" size={18} />{dictionary.error ? 'Try again' : 'Download dictionary'}
      </button>
    {/if}
    <div class="actions">
      <button onclick={onhighlight}><Icon name="highlight" size={16} stroke={1.8} />Highlight</button>
      <button onclick={onsearch}><Icon name="search" size={16} stroke={1.8} />In this book</button>
      <button onclick={wikipedia}><Icon name="external" size={16} stroke={1.8} />Wikipedia</button>
    </div>
  </div>
</BottomSheet>

<style>
  .body {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .word {
    margin: 0;
    font-family: var(--font-book);
    font-size: 24px;
    font-weight: 700;
  }
  .entries {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 38vh;
    overflow-y: auto;
  }
  .pos {
    margin: 0 0 4px;
    font-size: 13px;
    font-style: italic;
    color: var(--ui-accent);
  }
  ol {
    margin: 0;
    padding-left: 20px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 15px;
    line-height: 1.4;
  }
  .ex {
    color: var(--ui-muted);
  }
  .muted,
  .offer {
    margin: 0;
    font-size: 15px;
    color: var(--ui-muted);
    line-height: 1.4;
  }
  .err {
    margin: 0;
    font-size: 14px;
    color: var(--ui-err);
  }
  .source {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--ui-muted);
  }
  .bar {
    height: 6px;
    border-radius: 3px;
    background: var(--ui-line);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--ui-accent);
    transition: width 0.2s;
  }
  .primary {
    height: 46px;
    border: none;
    border-radius: 12px;
    background: var(--ui-accent);
    color: var(--ui-accent-text);
    font-size: 15px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .actions {
    display: flex;
    gap: 8px;
    margin-top: 6px;
  }
  .actions button {
    flex: 1;
    height: 42px;
    border: none;
    border-radius: 12px;
    background: var(--ui-chip);
    color: var(--ui-text);
    font-size: 13px;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    white-space: nowrap;
  }
</style>
