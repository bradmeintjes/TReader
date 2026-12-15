// App settings (not reading settings). Persisted in IndexedDB.
import { getSetting, setSetting } from './db'
import { SORT_KEYS, type SortKey } from './shelf'
import { PALETTES, initialPalette, type PaletteId, type ThemeMode } from './theme'

export type DarkMode = 'system' | 'on' | 'off'

const DARK_KEY = 'app.darkMode'
const PALETTE_KEY = 'app.palette'
const SHELF_KEY = 'library.shelf'

/** How the library is sorted and grouped. */
export interface ShelfPrefs {
  sort: SortKey
  groupSeries: boolean
  hideFinished: boolean
}
const SHELF_DEFAULTS: ShelfPrefs = { sort: 'recent', groupSeries: true, hideFinished: false }

class AppSettings {
  darkMode = $state<DarkMode>('system')
  palette = $state<PaletteId>(initialPalette())
  systemDark = $state(false)
  shelf = $state<ShelfPrefs>({ ...SHELF_DEFAULTS })
  loaded = $state(false)

  get theme(): ThemeMode {
    if (this.darkMode === 'on') return 'dark'
    if (this.darkMode === 'off') return 'light'
    return this.systemDark ? 'dark' : 'light'
  }

  async load() {
    this.darkMode = await getSetting<DarkMode>(DARK_KEY, 'system')
    const palette = await getSetting<PaletteId>(PALETTE_KEY, this.palette)
    this.palette = palette in PALETTES ? palette : 'forest'
    const shelf = { ...SHELF_DEFAULTS, ...(await getSetting<Partial<ShelfPrefs>>(SHELF_KEY, {})) }
    if (!SORT_KEYS.includes(shelf.sort)) shelf.sort = 'recent'
    this.shelf = shelf
    this.loaded = true
  }

  async setDarkMode(mode: DarkMode) {
    this.darkMode = mode
    await setSetting(DARK_KEY, mode)
  }

  async setPalette(id: PaletteId) {
    this.palette = id
    await setSetting(PALETTE_KEY, id)
  }

  async setShelf(p: Partial<ShelfPrefs>) {
    this.shelf = { ...this.shelf, ...p }
    await setSetting(SHELF_KEY, $state.snapshot(this.shelf))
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
