// App colour themes (Forest by default), from the mockups. Applied as CSS custom properties on <html>.
export type ThemeMode = 'light' | 'dark'

export interface UiTokens {
  bg: string
  surface: string
  line: string
  text: string
  muted: string
  accent: string
  accentText: string
  chip: string
  hero: string
  heroText: string
  heroMuted: string
  heroLabel: string
  heroGlow: string
  shadow: string
  badge: string
  err: string
}

export type PaletteId = 'forest' | 'ink' | 'terracotta' | 'plum' | 'slate' | 'mono'

/** App colour themes, from the mockups. Forest is the default. */
export const PALETTES: Record<PaletteId, Record<ThemeMode, UiTokens>> = {
  ink: {
    light: { bg: '#F4F1EA', surface: '#FFFFFF', line: '#E2DCCF', text: '#1B1F2A', muted: '#5B6070', accent: '#1E2A44', accentText: '#FFFFFF', chip: '#E9E4D8', hero: '#1E2A44', heroText: '#F7EFE2', heroMuted: '#C3C9D8', heroLabel: '#F0B04A', heroGlow: 'rgba(240,176,74,0.16)', shadow: 'rgba(30,42,68,0.22)', badge: '#C2410C', err: '#B42318' },
    dark: { bg: '#0E131D', surface: '#161D2B', line: '#283044', text: '#ECE7DD', muted: '#A7AEBF', accent: '#F0B04A', accentText: '#1E1608', chip: '#1F2738', hero: '#24304D', heroText: '#F7EFE2', heroMuted: '#C3C9D8', heroLabel: '#F0B04A', heroGlow: 'rgba(240,176,74,0.14)', shadow: 'rgba(0,0,0,0.5)', badge: '#C2410C', err: '#F97066' }
  },
  terracotta: {
    light: { bg: '#F7EFE6', surface: '#FFFBF6', line: '#E6D6C4', text: '#2B1D14', muted: '#6E5A4C', accent: '#B4532A', accentText: '#FFFFFF', chip: '#EFE2D3', hero: '#B4532A', heroText: '#FFF4EA', heroMuted: '#FBD9C3', heroLabel: '#FFE2C2', heroGlow: 'rgba(255,226,194,0.18)', shadow: 'rgba(120,60,30,0.22)', badge: '#1D4ED8', err: '#B42318' },
    dark: { bg: '#1A1310', surface: '#241A15', line: '#3B2C24', text: '#F3E6DA', muted: '#C2AC9C', accent: '#EC8A5B', accentText: '#2A120A', chip: '#30231C', hero: '#7E3519', heroText: '#FFF0E4', heroMuted: '#EBC2A8', heroLabel: '#FFC9A3', heroGlow: 'rgba(255,201,163,0.14)', shadow: 'rgba(0,0,0,0.5)', badge: '#2563EB', err: '#F97066' }
  },
  forest: {
    light: { bg: '#EDF2EC', surface: '#FFFFFF', line: '#D2DDD4', text: '#13231C', muted: '#51635A', accent: '#1F7A55', accentText: '#FFFFFF', chip: '#DFE8E0', hero: '#1D4A38', heroText: '#ECF7F0', heroMuted: '#B9D6C7', heroLabel: '#8FE0B9', heroGlow: 'rgba(143,224,185,0.16)', shadow: 'rgba(20,60,40,0.22)', badge: '#C2410C', err: '#B42318' },
    dark: { bg: '#0D1512', surface: '#15211C', line: '#273A32', text: '#E3EEE8', muted: '#9DB4A8', accent: '#5CCB97', accentText: '#062418', chip: '#1C2B25', hero: '#1E4636', heroText: '#ECF7F0', heroMuted: '#B9D6C7', heroLabel: '#8FE0B9', heroGlow: 'rgba(143,224,185,0.13)', shadow: 'rgba(0,0,0,0.5)', badge: '#C2410C', err: '#F97066' }
  },
  plum: {
    light: { bg: '#F5EFF3', surface: '#FFFFFF', line: '#E5D8E1', text: '#24161F', muted: '#6A5763', accent: '#6B2E5A', accentText: '#FFFFFF', chip: '#EDE2E9', hero: '#4A1F3F', heroText: '#FBEFF6', heroMuted: '#DDBFD2', heroLabel: '#F3B6A0', heroGlow: 'rgba(243,182,160,0.16)', shadow: 'rgba(74,31,63,0.22)', badge: '#C2410C', err: '#B42318' },
    dark: { bg: '#150E13', surface: '#20161D', line: '#36262F', text: '#F1E6EC', muted: '#BCA6B3', accent: '#E8A0BF', accentText: '#2A0D1C', chip: '#2A1D26', hero: '#43203A', heroText: '#FBEFF6', heroMuted: '#D8B9CB', heroLabel: '#F3B6A0', heroGlow: 'rgba(243,182,160,0.13)', shadow: 'rgba(0,0,0,0.5)', badge: '#C2410C', err: '#F97066' }
  },
  slate: {
    light: { bg: '#EEF1F4', surface: '#FFFFFF', line: '#D6DDE4', text: '#17202A', muted: '#56616E', accent: '#0F766E', accentText: '#FFFFFF', chip: '#E1E7ED', hero: '#22313F', heroText: '#EEF4F8', heroMuted: '#B8C6D3', heroLabel: '#5EEAD4', heroGlow: 'rgba(94,234,212,0.14)', shadow: 'rgba(34,49,63,0.22)', badge: '#C2410C', err: '#B42318' },
    dark: { bg: '#0F141A', surface: '#171E26', line: '#28323D', text: '#E6ECF1', muted: '#9EABB8', accent: '#2DD4BF', accentText: '#042F2B', chip: '#1E2731', hero: '#1F2C39', heroText: '#EEF4F8', heroMuted: '#B8C6D3', heroLabel: '#5EEAD4', heroGlow: 'rgba(94,234,212,0.12)', shadow: 'rgba(0,0,0,0.5)', badge: '#C2410C', err: '#F97066' }
  },
  mono: {
    light: { bg: '#FAFAF8', surface: '#FFFFFF', line: '#E4E4E0', text: '#111111', muted: '#5C5C5C', accent: '#111111', accentText: '#FFFFFF', chip: '#EEEEEA', hero: '#111111', heroText: '#FAFAF8', heroMuted: '#BDBDBD', heroLabel: '#FF7A6B', heroGlow: 'rgba(255,122,107,0.14)', shadow: 'rgba(0,0,0,0.2)', badge: '#D92D20', err: '#B42318' },
    dark: { bg: '#0B0B0B', surface: '#161616', line: '#2A2A2A', text: '#F2F2F0', muted: '#A6A6A6', accent: '#F2F2F0', accentText: '#111111', chip: '#1F1F1F', hero: '#1E1E1E', heroText: '#F2F2F0', heroMuted: '#B5B5B5', heroLabel: '#FF7A6B', heroGlow: 'rgba(255,122,107,0.12)', shadow: 'rgba(0,0,0,0.5)', badge: '#D92D20', err: '#F97066' }
  }
}

export const PALETTE_IDS: PaletteId[] = ['forest', 'ink', 'terracotta', 'plum', 'slate', 'mono']

export const PALETTE_LABELS: Record<PaletteId, string> = {
  forest: 'Forest',
  ink: 'Ink',
  terracotta: 'Terracotta',
  plum: 'Plum',
  slate: 'Slate',
  mono: 'Mono',
}

export const forest = PALETTES.forest

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())

/** CSS declarations for a token set, e.g. `--ui-bg: #EDF2EC`. */
export function cssVars(tokens: UiTokens): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(tokens)) out[`--ui-${kebab(k)}`] = v
  return out
}

export function applyTheme(mode: ThemeMode, palette: PaletteId = 'forest', root: HTMLElement = document.documentElement) {
  const tokens = (PALETTES[palette] ?? PALETTES.forest)[mode]
  for (const [k, v] of Object.entries(cssVars(tokens))) root.style.setProperty(k, v)
  root.dataset.theme = mode
  root.style.colorScheme = mode
  const meta = document.querySelector('meta[name="theme-color"]')
  meta?.setAttribute('content', tokens.bg)
  try {
    localStorage.setItem(LAST_THEME_KEY, mode)
    localStorage.setItem(LAST_PALETTE_KEY, palette)
  } catch {
    // Storage unavailable; only costs a flash on next start.
  }
}

const LAST_THEME_KEY = 'treader.lastTheme'
const LAST_PALETTE_KEY = 'treader.lastPalette'

/** The theme used last time, so the first paint matches before settings load. */
export function initialTheme(): ThemeMode {
  try {
    const last = localStorage.getItem(LAST_THEME_KEY)
    if (last === 'light' || last === 'dark') return last
  } catch {
    // Fall through.
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** The palette used last time, for the first paint. */
export function initialPalette(): PaletteId {
  try {
    const last = localStorage.getItem(LAST_PALETTE_KEY) as PaletteId | null
    if (last && last in PALETTES) return last
  } catch {
    // Fall through.
  }
  return 'forest'
}
