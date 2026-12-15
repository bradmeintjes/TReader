// Every link that would leave the app asks first: links inside books and in the app itself.
class LinkPrompt {
  url = $state<string | null>(null)

  ask(url: string) {
    this.url = url
  }

  open() {
    const url = this.url
    this.url = null
    // Capacitor hands window.open on to the system browser.
    if (url) window.open(url, '_blank', 'noopener')
  }

  cancel() {
    this.url = null
  }
}

export const linkPrompt = new LinkPrompt()

/** Catch taps on external links in a document (the app, or a book's frame). */
export function promptForLinks(doc: Document) {
  doc.addEventListener(
    'click',
    (e) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a) return
      const href = a.getAttribute('href') ?? ''
      if (!/^(https?|mailto|tel):/i.test(href)) return
      e.preventDefault()
      e.stopPropagation()
      linkPrompt.ask(href)
    },
    true,
  )
}
