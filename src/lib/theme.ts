// Forest colour theme, from the mockups. Applied as CSS custom properties on <html>.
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

export const forest: Record<ThemeMode, UiTokens> = {
  light: {
    bg: '#EDF2EC',
    surface: '#FFFFFF',
    line: '#D2DDD4',
    text: '#13231C',
    muted: '#51635A',
    accent: '#1F7A55',
    accentText: '#FFFFFF',
    chip: '#DFE8E0',
    hero: '#1D4A38',
    heroText: '#ECF7F0',
    heroMuted: '#B9D6C7',
    heroLabel: '#8FE0B9',
    heroGlow: 'rgba(143,224,185,0.16)',
    shadow: 'rgba(20,60,40,0.22)',
    badge: '#C2410C',
    err: '#B42318',
  },
  dark: {
    bg: '#0D1512',
    surface: '#15211C',
    line: '#273A32',
    text: '#E3EEE8',
    muted: '#9DB4A8',
    accent: '#5CCB97',
    accentText: '#062418',
    chip: '#1C2B25',
    hero: '#1E4636',
    heroText: '#ECF7F0',
    heroMuted: '#B9D6C7',
    heroLabel: '#8FE0B9',
    heroGlow: 'rgba(143,224,185,0.13)',
    shadow: 'rgba(0,0,0,0.5)',
    badge: '#C2410C',
    err: '#F97066',
  },
}

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())

/** CSS declarations for a token set, e.g. `--ui-bg: #EDF2EC`. */
export function cssVars(tokens: UiTokens): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(tokens)) out[`--ui-${kebab(k)}`] = v
  return out
}

export function applyTheme(mode: ThemeMode, root: HTMLElement = document.documentElement) {
  for (const [k, v] of Object.entries(cssVars(forest[mode]))) root.style.setProperty(k, v)
  root.dataset.theme = mode
  root.style.colorScheme = mode
  const meta = document.querySelector('meta[name="theme-color"]')
  meta?.setAttribute('content', forest[mode].bg)
  try {
    localStorage.setItem(LAST_THEME_KEY, mode)
  } catch {
    // Storage unavailable; only costs a flash on next start.
  }
}

const LAST_THEME_KEY = 'treader.lastTheme'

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
