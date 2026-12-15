import { describe, expect, it } from 'vitest'
import { DEFAULT_READING, PAGE_THEMES, pageColors, type PageThemeId } from './reading.svelte'

const ids = Object.keys(PAGE_THEMES) as PageThemeId[]

describe('page themes', () => {
  it('each theme has its own colours in light and in dark mode', () => {
    for (const dark of [false, true]) {
      const looks = ids.map((theme) => {
        const c = pageColors({ ...DEFAULT_READING, theme, followDark: true }, dark)
        return `${c.bg}/${c.text}`
      })
      // Bold shares Classic's page, like Apple Books; it differs by weight.
      expect(new Set(looks).size).toBeGreaterThanOrEqual(ids.length - 1)
    }
  })

  it('dark pages only when the app is dark and the switch is on', () => {
    const calm = { ...DEFAULT_READING, theme: 'calm' as const }
    expect(pageColors({ ...calm, followDark: true }, true)).toMatchObject({ bg: PAGE_THEMES.calm.night.bg, dark: true })
    expect(pageColors({ ...calm, followDark: false }, true)).toMatchObject({ bg: PAGE_THEMES.calm.light.bg, dark: false })
    expect(pageColors({ ...calm, followDark: true }, false)).toMatchObject({ bg: PAGE_THEMES.calm.light.bg, dark: false })
  })

  it('Quiet is a dark page even in light mode', () => {
    expect(pageColors({ ...DEFAULT_READING, theme: 'quiet' }, false).dark).toBe(true)
  })
})
