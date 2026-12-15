import { describe, expect, it, vi } from 'vitest'
import { linkPrompt, promptForLinks } from './links-prompt.svelte'

describe('link prompt', () => {
  promptForLinks(document)

  const tap = (href: string) => {
    const a = document.createElement('a')
    a.href = href
    a.textContent = 'link'
    document.body.append(a)
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true })
    a.dispatchEvent(ev)
    a.remove()
    return ev.defaultPrevented
  }

  it('asks before following a web, mail or phone link', () => {
    for (const href of ['https://example.org/a', 'http://x.test', 'mailto:a@b.c', 'tel:123']) {
      expect(tap(href)).toBe(true)
      expect(linkPrompt.url).toBe(href)
      linkPrompt.cancel()
    }
  })

  it('leaves in-page links alone', () => {
    expect(tap('#notes')).toBe(false)
    expect(linkPrompt.url).toBeNull()
  })

  it('opens only after Open, and Cancel opens nothing', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    linkPrompt.ask('https://example.org')
    linkPrompt.cancel()
    expect(open).not.toHaveBeenCalled()
    linkPrompt.ask('https://example.org')
    linkPrompt.open()
    expect(open).toHaveBeenCalledWith('https://example.org', '_blank', 'noopener')
    expect(linkPrompt.url).toBeNull()
  })
})
