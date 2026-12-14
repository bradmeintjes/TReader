import { describe, expect, it } from 'vitest'
import { cssVars, forest } from './theme'

describe('theme', () => {
  it('maps tokens to CSS variables', () => {
    const v = cssVars(forest.light)
    expect(v['--ui-bg']).toBe('#EDF2EC')
    expect(v['--ui-accent-text']).toBe('#FFFFFF')
  })

  it('light and dark define the same tokens', () => {
    expect(Object.keys(forest.dark).sort()).toEqual(Object.keys(forest.light).sort())
  })
})
