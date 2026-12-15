// The offline dictionary: whether it is on the phone, downloading it once, and lookups.
// On Android the Dictionary plugin downloads WordNet 3.1 and reads its files. In the
// browser (and the UI tests) a small demo set of real entries stands in for it.
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { getSetting, setSetting } from '../db'
import { isNative } from '../platform'
import { lookup, type Entry, type Pos, type Source } from './wordnet'

interface DictionaryPlugin {
  status(): Promise<{ installed: boolean; bytes: number }>
  install(): Promise<{ installed: boolean; bytes: number }>
  remove(): Promise<void>
  indexLine(o: { pos: Pos; lemma: string }): Promise<{ line?: string }>
  dataLines(o: { pos: Pos; offsets: number[] }): Promise<{ lines: string[] }>
  addListener(event: 'progress', fn: (e: { fraction: number }) => void): Promise<PluginListenerHandle>
}

const plugin = registerPlugin<DictionaryPlugin>('Dictionary')

/** Roughly what the one-time download is, for the offer. */
export const DOWNLOAD_MB = 11

const nativeSource: Source = {
  async indexLine(pos, lemma) {
    return (await plugin.indexLine({ pos, lemma })).line || null
  },
  async dataLines(pos, offsets) {
    return (await plugin.dataLines({ pos, offsets })).lines
  },
}

/** The browser's stand-in: the demo files, read whole (they're a few KB). */
export function textSource(read: (name: string) => Promise<string>): Source {
  const files = new Map<string, Promise<string>>()
  const file = (name: string) => {
    if (!files.has(name)) files.set(name, read(name))
    return files.get(name)!
  }
  return {
    async indexLine(pos, lemma) {
      const text = await file(`index.${pos}`)
      return text.split('\n').find((l) => !l.startsWith(' ') && l.split(' ', 1)[0] === lemma) ?? null
    },
    async dataLines(pos, offsets) {
      const bytes = new TextEncoder().encode(await file(`data.${pos}`))
      return offsets.map((o) => {
        const end = bytes.indexOf(10, o)
        return new TextDecoder().decode(bytes.subarray(o, end < 0 ? undefined : end))
      })
    },
  }
}

const demoSource = textSource(async (name) => {
  const res = await fetch(`${import.meta.env.BASE_URL}dictionary-demo/${name}`)
  if (!res.ok) throw new Error('Demo dictionary missing')
  return res.text()
})

const WEB_KEY = 'dictionary.demoInstalled'

export type DictionaryState = 'unknown' | 'none' | 'downloading' | 'ready'

class Dictionary {
  state = $state<DictionaryState>('unknown')
  progress = $state(0)
  bytes = $state(0)
  error = $state<string | null>(null)

  async refresh() {
    if (this.state === 'downloading') return
    if (isNative) {
      const s = await plugin.status()
      this.bytes = s.bytes
      this.state = s.installed ? 'ready' : 'none'
    } else {
      const on = await getSetting(WEB_KEY, false)
      this.bytes = on ? 28_096_935 : 0
      this.state = on ? 'ready' : 'none'
    }
  }

  async install() {
    if (this.state === 'downloading' || this.state === 'ready') return
    this.state = 'downloading'
    this.progress = 0
    this.error = null
    let listener: PluginListenerHandle | null = null
    try {
      if (isNative) {
        listener = await plugin.addListener('progress', (e) => (this.progress = e.fraction))
        const s = await plugin.install()
        this.bytes = s.bytes
      } else {
        // Nothing to download in the browser; show the same progress the phone would.
        for (let i = 1; i <= 10; i++) {
          await new Promise((r) => setTimeout(r, 60))
          this.progress = i / 10
        }
        await setSetting(WEB_KEY, true)
        this.bytes = 28_096_935
      }
      this.state = 'ready'
    } catch (e) {
      this.error = e instanceof Error && e.message ? e.message : "Couldn't download the dictionary."
      this.state = 'none'
    } finally {
      void listener?.remove()
    }
  }

  async remove() {
    if (isNative) await plugin.remove()
    else await setSetting(WEB_KEY, false)
    this.bytes = 0
    this.state = 'none'
  }

  async lookup(word: string): Promise<Entry[]> {
    return lookup(isNative ? nativeSource : demoSource, word)
  }
}

export const dictionary = new Dictionary()
