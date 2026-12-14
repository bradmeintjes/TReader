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

export interface PageTheme {
  label: string
  bg: string
  text: string
  muted: string
  font: Exclude<FontId, 'theme' | 'publisher'>
  weight: number
}

export const PAGE_THEMES: Record<PageThemeId, PageTheme> = {
  classic: { label: 'Classic', bg: '#FFFFFF', text: '#1B1C1E', muted: '#62656B', font: 'literata', weight: 400 },
  quiet: { label: 'Quiet', bg: '#4A4B4F', text: '#E6E6E8', muted: '#C2C3C8', font: 'system', weight: 400 },
  paper: { label: 'Paper', bg: '#F3EAD7', text: '#3A2E20', muted: '#6B5B45', font: 'merriweather', weight: 400 },
  bold: { label: 'Bold', bg: '#FFFFFF', text: '#000000', muted: '#55585E', font: 'system', weight: 700 },
  calm: { label: 'Calm', bg: '#ECE3D3', text: '#433A2F', muted: '#665A4B', font: 'literata', weight: 400 },
  focus: { label: 'Focus', bg: '#FFFCF2', text: '#22201C', muted: '#625E56', font: 'atkinson', weight: 400 },
}

export const NIGHT = { bg: '#101114', text: '#D9D7D2', muted: '#9A9893', rule: '#2C2E33' }

export const FONT_STACKS: Record<Exclude<FontId, 'theme' | 'publisher'>, string> = {
  literata: "'Literata Variable', Literata, Georgia, serif",
  merriweather: "'Merriweather', Georgia, serif",
  atkinson: "'Atkinson Hyperlegible', system-ui, sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
}

export const LINE_HEIGHTS = [1.35, 1.55, 1.75, 1.95]
export const MARGINS = ['4%', '7%', '11%']

export interface PageColors {
  bg: string
  text: string
  muted: string
  rule: string
  dark: boolean
}

export function pageColors(s: ReadingSettings, appDark: boolean): PageColors {
  const t = PAGE_THEMES[s.theme]
  if (s.followDark && appDark && s.theme !== 'quiet') return { ...NIGHT, dark: true }
  return {
    bg: t.bg,
    text: t.text,
    muted: t.muted,
    rule: s.theme === 'quiet' ? '#6A6B70' : '#DDDAD2',
    dark: s.theme === 'quiet',
  }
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
