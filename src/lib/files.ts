// Book file storage. On Android new books are written into app storage via Capacitor
// Filesystem, then the BookStore plugin moves them into the user's book folder if one is
// set. In the web build the Filesystem plugin falls back to IndexedDB.
import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'

export interface BookStorePlugin {
  info(): Promise<{ folder: string | null }>
  pickFolder(o: { names: string[] }): Promise<{ cancelled?: boolean; folder?: string }>
  useAppStorage(o: { names: string[] }): Promise<void>
  adopt(o: { name: string }): Promise<void>
  locate(o: { name: string }): Promise<{ uri: string }>
  exists(o: { name: string }): Promise<{ exists: boolean }>
  remove(o: { name: string }): Promise<void>
  backup(o: { manifest: string; names: string[]; fileName: string }): Promise<{ cancelled: boolean }>
  restore(): Promise<{ cancelled: boolean; manifest?: string }>
}

export const bookStore = registerPlugin<BookStorePlugin>('BookStore')
const native = () => Capacitor.isNativePlatform()

const DIR = Directory.Data
const ROOT = 'books'
/** Bytes per bridge call when saving a book on Android. */
const WRITE_CHUNK = 512 * 1024

export function bytesToBase64(bytes: Uint8Array): string {
  let s = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(s)
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function ensureRoot() {
  try {
    await Filesystem.mkdir({ path: ROOT, directory: DIR, recursive: true })
  } catch {
    // Already exists.
  }
}

export const bookFiles = {
  async write(name: string, data: Uint8Array): Promise<void> {
    await ensureRoot()
    const path = `${ROOT}/${name}`
    if (!native()) {
      await Filesystem.writeFile({ path, directory: DIR, data: bytesToBase64(data) })
      return
    }
    // In small pieces: one huge base64 string can stall the reader and run the WebView out
    // of memory, which is what made big downloads crash the app mid-book.
    for (let i = 0; i < Math.max(1, data.length); i += WRITE_CHUNK) {
      const part = bytesToBase64(data.subarray(i, i + WRITE_CHUNK))
      if (i === 0) await Filesystem.writeFile({ path, directory: DIR, data: part })
      else await Filesystem.appendFile({ path, directory: DIR, data: part })
    }
    await bookStore.adopt({ name })
  },

  async read(name: string): Promise<Uint8Array> {
    const path = `${ROOT}/${name}`
    if (native()) {
      // Stream through the WebView's local server instead of base64 over the bridge.
      const { uri } = await bookStore.locate({ name })
      const res = await fetch(Capacitor.convertFileSrc(uri))
      if (!res.ok) throw new Error(`read failed: ${res.status}`)
      return new Uint8Array(await res.arrayBuffer())
    }
    const { data } = await Filesystem.readFile({ path, directory: DIR })
    if (typeof data === 'string') return base64ToBytes(data)
    return new Uint8Array(await data.arrayBuffer())
  },

  async remove(name: string): Promise<void> {
    if (native()) return bookStore.remove({ name })
    try {
      await Filesystem.deleteFile({ path: `${ROOT}/${name}`, directory: DIR })
    } catch {
      // Already gone.
    }
  },

  async exists(name: string): Promise<boolean> {
    if (native()) return (await bookStore.exists({ name })).exists
    try {
      await Filesystem.stat({ path: `${ROOT}/${name}`, directory: DIR })
      return true
    } catch {
      return false
    }
  },
}
