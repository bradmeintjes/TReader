import { describe, expect, it } from 'vitest'
import { nav } from './nav.svelte'

describe('nav', () => {
  it('pushes and pops screens, and stops at the library', () => {
    nav.reset()
    nav.go({ name: 'settings' })
    expect(nav.current.name).toBe('settings')
    expect(nav.back()).toBe(true)
    expect(nav.current.name).toBe('library')
    expect(nav.back()).toBe(false)
  })

  it('closes overlays before leaving the screen', () => {
    nav.reset()
    nav.go({ name: 'downloads' })
    let closed = 0
    nav.pushOverlay(() => closed++)
    expect(nav.back()).toBe(true)
    expect(closed).toBe(1)
    expect(nav.current.name).toBe('downloads')
    nav.back()
    expect(nav.current.name).toBe('library')
  })

  it('an unregistered overlay is not closed by Back', () => {
    nav.reset()
    let closed = 0
    const off = nav.pushOverlay(() => closed++)
    off()
    expect(nav.back()).toBe(false)
    expect(closed).toBe(0)
  })
})
