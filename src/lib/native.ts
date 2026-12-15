// Downloads and Incoming plugins (Kotlin, see android/). Not available in the web build.
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

export interface DownloadsPlugin {
  /** skip: paths inside a torrent of books the library already has. */
  start(o: { id: string; url: string; title?: string; keepSharing?: boolean; skip?: string[] }): Promise<void>
  /** Off stops seeding finished torrents straight away. */
  setKeepSharing(o: { on: boolean }): Promise<void>
  cancel(o: { id: string }): Promise<void>
  remove(o: { id: string }): Promise<void>
  addListener(
    e: 'progress',
    fn: (d: { id: string; received: number; total: number; title?: string; books?: number }) => void,
  ): Promise<PluginListenerHandle>
  addListener(
    e: 'done',
    fn: (d: { id: string; path?: string; name?: string; files?: { path: string; name: string; source?: string }[] }) => void,
  ): Promise<PluginListenerHandle>
  /** Torrents: one book finished early; more are still downloading. */
  addListener(
    e: 'file',
    fn: (d: { id: string; path: string; name: string; source?: string }) => void,
  ): Promise<PluginListenerHandle>
  addListener(e: 'error', fn: (d: { id: string; message: string }) => void): Promise<PluginListenerHandle>
}

export type IncomingItem =
  | { kind: 'file'; path: string; name: string }
  | { kind: 'link'; url: string }
  | { kind: 'error'; message: string }

export interface IncomingPlugin {
  takePending(): Promise<{ items: IncomingItem[] }>
  remove(o: { path: string }): Promise<void>
  addListener(e: 'incoming', fn: () => void): Promise<PluginListenerHandle>
}

export const nativeDownloads = registerPlugin<DownloadsPlugin>('Downloads')
export const incoming = registerPlugin<IncomingPlugin>('Incoming')

/** Read a file the native side wrote into the cache. */
export async function readNativeFile(path: string, name: string): Promise<File> {
  const res = await fetch(Capacitor.convertFileSrc(path))
  if (!res.ok) throw new Error(`read failed: ${res.status}`)
  return new File([await res.blob()], name)
}
