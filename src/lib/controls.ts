// Reader device controls: real brightness, keep-awake and volume-key page turns on Android.
// In the browser these do nothing (the reader dims with an overlay instead).
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { isNative } from './platform'

interface ReaderControlsPlugin {
  appReady(): Promise<void>
  setBrightness(o: { brightness: number }): Promise<void>
  setKeepAwake(o: { on: boolean }): Promise<void>
  setVolumeKeys(o: { enabled: boolean }): Promise<void>
  setTextMenu(o: { enabled: boolean }): Promise<void>
  addListener(
    event: 'volumeKey',
    fn: (e: { direction: 'next' | 'prev' }) => void,
  ): Promise<PluginListenerHandle>
}

const plugin = registerPlugin<ReaderControlsPlugin>('ReaderControls')

export const controls = {
  native: isNative,
  /** The first screen has drawn: Android can drop the splash screen. */
  async appReady() {
    if (isNative) await plugin.appReady()
  },
  /** 0..1, or null to follow the system. */
  async setBrightness(v: number | null) {
    if (isNative) await plugin.setBrightness({ brightness: v ?? -1 })
  },
  async setKeepAwake(on: boolean) {
    if (isNative) await plugin.setKeepAwake({ on })
  },
  async setVolumeKeys(enabled: boolean) {
    if (isNative) await plugin.setVolumeKeys({ enabled })
  },
  /** Android's own Copy/Share menu for selected text (the reader hides it). */
  async setTextMenu(enabled: boolean) {
    if (isNative) await plugin.setTextMenu({ enabled })
  },
  async onVolumeKey(fn: (dir: 'next' | 'prev') => void): Promise<() => void> {
    if (!isNative) return () => {}
    const h = await plugin.addListener('volumeKey', (e) => fn(e.direction))
    return () => void h.remove()
  },
}
