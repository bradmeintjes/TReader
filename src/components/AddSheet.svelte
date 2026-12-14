<script lang="ts">
  import { Clipboard } from '@capacitor/clipboard'
  import BottomSheet from './BottomSheet.svelte'
  import Icon from './Icon.svelte'
  import { downloads } from '../lib/downloads.svelte'
  import { linkHint } from '../lib/links'
  import { isNative } from '../lib/platform'

  let { onclose, onchoosefiles, ondownload }: { onclose: () => void; onchoosefiles: () => void; ondownload: () => void } =
    $props()

  let link = $state('')
  let hint = $derived(linkHint(link))

  async function paste() {
    try {
      const text = isNative ? (await Clipboard.read()).value : await navigator.clipboard.readText()
      if (text) link = text.trim()
    } catch {
      // Clipboard empty or not allowed.
    }
  }

  async function download() {
    if (!hint.ok) return
    if (await downloads.add(link)) ondownload()
  }
</script>

<BottomSheet label="Add books" {onclose}>
  <div class="body">
    <h2>Add books</h2>
    <button class="files" onclick={onchoosefiles}>
      <span class="ficon"><Icon name="file" size={22} /></span>
      <span class="ftext">
        <span class="ftitle">Choose files</span>
        <span class="muted small">EPUB, PDF, MOBI, AZW3, FB2, CBZ</span>
      </span>
    </button>
    <div class="or muted"><span></span>or<span></span></div>
    <label class="field">
      <span class="flabel">Link</span>
      <span class="inrow">
        <input
          type="url"
          inputmode="url"
          autocomplete="off"
          placeholder="Magnet link or link to a book"
          class:bad={!!link.trim() && !hint.ok}
          bind:value={link}
          onkeydown={(e) => e.key === 'Enter' && download()} />
        <button class="paste" onclick={paste}>Paste</button>
      </span>
    </label>
    {#if hint.message}
      <span class="hint" class:err={!hint.ok} role={hint.ok ? undefined : 'alert'}>{hint.message}</span>
    {/if}
    <button class="go" disabled={!hint.ok} onclick={download}>Download book</button>
    <span class="muted foot">You can also share a book or a link to TReader from any app.</span>
  </div>
</BottomSheet>

<style>
  .body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 0 8px;
  }
  h2 {
    margin: 0;
    font-size: 19px;
    font-weight: 700;
  }
  .files {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px;
    border-radius: 14px;
    border: 1px solid var(--ui-line);
    background: var(--ui-bg);
    color: var(--ui-text);
    text-align: left;
  }
  .ficon {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: var(--ui-accent);
    color: var(--ui-accent-text);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .ftext {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .ftitle {
    font-size: 15px;
    font-weight: 600;
  }
  .small {
    font-size: 12px;
  }
  .or {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 12px;
  }
  .or span {
    flex: 1;
    height: 1px;
    background: var(--ui-line);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .flabel {
    font-size: 13px;
    font-weight: 600;
  }
  .inrow {
    display: flex;
    gap: 8px;
  }
  input {
    flex: 1;
    min-width: 0;
    height: 46px;
    padding: 0 12px;
    border-radius: 12px;
    border: 1.5px solid var(--ui-line);
    background: var(--ui-bg);
    color: var(--ui-text);
    font-size: 14px;
    outline: none;
    user-select: text;
  }
  input.bad {
    border-color: var(--ui-err);
  }
  .paste {
    height: 46px;
    padding: 0 14px;
    border-radius: 12px;
    border: none;
    background: var(--ui-chip);
    color: var(--ui-text);
    font-size: 14px;
    font-weight: 600;
  }
  .hint {
    margin-top: -6px;
    font-size: 13px;
    color: var(--ui-muted);
  }
  .hint.err {
    color: var(--ui-err);
  }
  .go {
    height: 48px;
    border-radius: 14px;
    border: none;
    background: var(--ui-accent);
    color: var(--ui-accent-text);
    font-size: 15px;
    font-weight: 700;
  }
  .go:disabled {
    opacity: 0.45;
  }
  .foot {
    font-size: 12px;
    line-height: 1.45;
  }
</style>
