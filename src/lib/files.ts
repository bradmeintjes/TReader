// Book file storage. On Android this is app storage via Capacitor Filesystem;
// in the web build the Filesystem plugin falls back to IndexedDB.
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'

const DIR = Directory.Data
const ROOT = 'books'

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
    await Filesystem.writeFile({ path: `${ROOT}/${name}`, directory: DIR, data: bytesToBase64(data) })
  },

  async read(name: string): Promise<Uint8Array> {
    const path = `${ROOT}/${name}`
    if (Capacitor.isNativePlatform()) {
      // Stream through the WebView's local server instead of base64 over the bridge.
      const { uri } = await Filesystem.getUri({ path, directory: DIR })
      const res = await fetch(Capacitor.convertFileSrc(uri))
      return new Uint8Array(await res.arrayBuffer())
    }
    const { data } = await Filesystem.readFile({ path, directory: DIR })
    if (typeof data === 'string') return base64ToBytes(data)
    return new Uint8Array(await data.arrayBuffer())
  },

  async remove(name: string): Promise<void> {
    try {
      await Filesystem.deleteFile({ path: `${ROOT}/${name}`, directory: DIR })
    } catch {
      // Already gone.
    }
  },

  async exists(name: string): Promise<boolean> {
    try {
      await Filesystem.stat({ path: `${ROOT}/${name}`, directory: DIR })
      return true
    } catch {
      return false
    }
  },
}
