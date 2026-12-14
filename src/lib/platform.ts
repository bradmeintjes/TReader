// Thin wrappers over Capacitor so the rest of the app also runs in a browser.
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { App } from '@capacitor/app'
import type { ThemeMode } from './theme'

export const isNative = Capacitor.isNativePlatform()

export function onBackButton(handler: () => boolean) {
  if (isNative) {
    void App.addListener('backButton', () => {
      if (!handler()) void App.minimizeApp()
    })
  }
  // Web build (and tests): Escape acts as Back.
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') handler()
  })
}

export async function setSystemBars(mode: ThemeMode) {
  if (!isNative) return
  // DARK = light icons on a dark background.
  await SystemBars.setStyle({ style: mode === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
}

export interface AppInfo {
  version: string
  build: string
}

export async function appInfo(): Promise<AppInfo> {
  if (isNative) {
    const info = await App.getInfo()
    return { version: info.version, build: info.build }
  }
  return { version: __APP_VERSION__, build: 'web' }
}

export function watchSystemDark(cb: (dark: boolean) => void) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  cb(mq.matches)
  mq.addEventListener('change', (e) => cb(e.matches))
}
