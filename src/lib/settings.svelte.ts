// App settings (not reading settings). Persisted in IndexedDB.
import { getSetting, setSetting } from './db'
import type { ThemeMode } from './theme'

export type DarkMode = 'system' | 'on' | 'off'

const DARK_KEY = 'app.darkMode'

class AppSettings {
  darkMode = $state<DarkMode>('system')
  systemDark = $state(false)
  loaded = $state(false)

  get theme(): ThemeMode {
    if (this.darkMode === 'on') return 'dark'
    if (this.darkMode === 'off') return 'light'
    return this.systemDark ? 'dark' : 'light'
  }

  async load() {
    this.darkMode = await getSetting<DarkMode>(DARK_KEY, 'system')
    this.loaded = true
  }

  async setDarkMode(mode: DarkMode) {
    this.darkMode = mode
    await setSetting(DARK_KEY, mode)
  }

  /** Settings row tap: Auto -> On -> Off -> Auto. */
  async cycleDarkMode() {
    const next: Record<DarkMode, DarkMode> = { system: 'on', on: 'off', off: 'system' }
    await this.setDarkMode(next[this.darkMode])
  }
}

export const appSettings = new AppSettings()

export function darkModeLabel(m: DarkMode): string {
  return m === 'system' ? 'Auto' : m === 'on' ? 'On' : 'Off'
}
