// Reading settings (one global set) and the CSS injected into book pages.
import { getSetting, setSetting } from './db'

export type PageThemeId = 'classic' | 'quiet' | 'paper' | 'bold' | 'calm' | 'focus'
export type FontId = 'theme' | 'literata' | 'merriweather' | 'atkinson' | 'system' | 'publisher'

export interface ReadingSettings {
  theme: PageThemeId
  font: FontId
  /** Text size in px. */
  size: number
  bold: boolean
  justify: boolean
  /** Dark pages when the app is dark. */
  followDark: boolean
  /** 0..3: Tight, Normal, Relaxed, Airy */
  leading: number
  /** 0..2: Narrow, Normal, Wide */
  margin: number
  /** 0..100, or null to follow the system brightness. */
  brightness: number | null
  volumeKeys: boolean
  mode: 'paged' | 'scroll'
  animate: boolean
  pdfZoom: 'fit-page' | 'fit-width'
  pdfInvert: boolean
}

export const DEFAULT_READING: ReadingSettings = {
  theme: 'classic',
  font: 'theme',
  size: 18,
  bold: false,
  justify: true,
  followDark: true,
  leading: 1,
  margin: 1,
  brightness: null,
  volumeKeys: true,
  mode: 'paged',
  animate: true,
  pdfZoom: 'fit-page',
  pdfInvert: false,
}

export interface PageColors {
  bg: string
  text: string
  muted: string
  rule: string
  dark: boolean
}

type Palette = Omit<PageColors, 'dark'>

export interface PageTheme {
  label: string
  font: Exclude<FontId, 'theme' | 'publisher'>
  weight: number
  /** Like Apple Books, each theme has its own light and dark colours. */
  light: Palette & { dark?: boolean }
  night: Palette
}

export const PAGE_THEMES: Record<PageThemeId, PageTheme> = {
  classic: {
    label: 'Classic', font: 'literata', weight: 400,
    light: { bg: '#FFFFFF', text: '#1B1C1E', muted: '#62656B', rule: '#DDDDDD' },
    night: { bg: '#000000', text: '#E4E4E6', muted: '#8E8E93', rule: '#2C2C2E' },
  },
  quiet: {
    label: 'Quiet', font: 'system', weight: 400,
    light: { bg: '#4A4B4F', text: '#E6E6E8', muted: '#C2C3C8', rule: '#6A6B70', dark: true },
    night: { bg: '#2B2B2E', text: '#A9A9AE', muted: '#7C7C82', rule: '#3E3E42' },
  },
  paper: {
    label: 'Paper', font: 'merriweather', weight: 400,
    light: { bg: '#EDEBE6', text: '#2B2A28', muted: '#6D6A64', rule: '#D3CFC6' },
    night: { bg: '#262624', text: '#DAD7D0', muted: '#96928A', rule: '#3A3936' },
  },
  bold: {
    label: 'Bold', font: 'system', weight: 700,
    light: { bg: '#FFFFFF', text: '#000000', muted: '#55585E', rule: '#DDDDDD' },
    night: { bg: '#000000', text: '#FFFFFF', muted: '#A1A1A6', rule: '#2C2C2E' },
  },
  calm: {
    label: 'Calm', font: 'literata', weight: 400,
    light: { bg: '#EFE2C8', text: '#433A2F', muted: '#6E604E', rule: '#D8C9AC' },
    night: { bg: '#3A3126', text: '#E5D6BB', muted: '#A9997F', rule: '#4D4234' },
  },
  focus: {
    label: 'Focus', font: 'atkinson', weight: 400,
    light: { bg: '#FFFAEB', text: '#22201C', muted: '#625E56', rule: '#E6DFC9' },
    night: { bg: '#1F1D19', text: '#F2E6C9', muted: '#A39A86', rule: '#34312A' },
  },
}

export const FONT_STACKS: Record<Exclude<FontId, 'theme' | 'publisher'>, string> = {
  literata: "'Literata Variable', Literata, Georgia, serif",
  merriweather: "'Merriweather', Georgia, serif",
  atkinson: "'Atkinson Hyperlegible', system-ui, sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
}

export const LINE_HEIGHTS = [1.35, 1.55, 1.75, 1.95]
export const MARGINS = ['4%', '7%', '11%']

/** The theme's dark colours when "Dark pages in dark mode" is on and the app is dark. */
export function themeColors(id: PageThemeId, night: boolean): PageColors {
  const t = PAGE_THEMES[id]
  if (night) return { ...t.night, dark: true }
  const { dark, ...rest } = t.light
  return { ...rest, dark: !!dark }
}

export function pageColors(s: ReadingSettings, appDark: boolean): PageColors {
  return themeColors(s.theme, s.followDark && appDark)
}

/** Stylesheet for the book's own documents. */
export function bookCss(s: ReadingSettings, colors: PageColors): string {
  const t = PAGE_THEMES[s.theme]
  const font = s.font === 'publisher' ? null : FONT_STACKS[s.font === 'theme' ? t.font : s.font]
  const weight = s.bold ? 700 : t.weight
  const lh = LINE_HEIGHTS[s.leading] ?? LINE_HEIGHTS[1]
  const fonts = typeof document === 'undefined' ? 'fonts/fonts.css' : new URL('fonts/fonts.css', document.baseURI).href
  return `
    @import url("${fonts}");
    @namespace epub "http://www.idpf.org/2007/ops";
    html {
      color-scheme: ${colors.dark ? 'dark' : 'light'};
      background: ${colors.bg} !important;
      color: ${colors.text} !important;
      font-size: ${s.size}px !important;
      -webkit-text-size-adjust: none;
    }
    body { background: transparent !important; color: inherit !important; }
    ${font ? `body, p, li, blockquote, dd, div, span, h1, h2, h3, h4, h5, h6 { font-family: ${font} !important; }` : ''}
    body, p, li, blockquote, dd { font-weight: ${weight}; }
    p, li, blockquote, dd {
      line-height: ${lh} !important;
      text-align: ${s.justify ? 'justify' : 'start'};
      hyphens: ${s.justify ? 'auto' : 'manual'};
      -webkit-hyphens: ${s.justify ? 'auto' : 'manual'};
      widows: 2;
      orphans: 2;
    }
    [align="left"] { text-align: left; }
    [align="right"] { text-align: right; }
    [align="center"] { text-align: center; }
    a:link, a:visited { color: inherit; text-decoration-color: ${colors.muted}; }
    pre { white-space: pre-wrap !important; }
    img, svg { max-width: 100%; height: auto; }
    aside[epub|type~="footnote"], aside[epub|type~="endnote"], aside[epub|type~="note"], aside[epub|type~="rearnote"] {
      display: none;
    }
  `
}

const KEY = 'reading'

class Reading {
  s = $state<ReadingSettings>({ ...DEFAULT_READING })

  async load() {
    this.s = { ...DEFAULT_READING, ...(await getSetting<Partial<ReadingSettings>>(KEY, {})) }
  }

  async set(patch: Partial<ReadingSettings>) {
    this.s = { ...this.s, ...patch }
    await setSetting(KEY, $state.snapshot(this.s))
  }

  async reset() {
    this.s = { ...DEFAULT_READING }
    await setSetting(KEY, { ...DEFAULT_READING })
  }
}

export const reading = new Reading()
