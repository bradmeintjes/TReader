// Title, author and cover, read with foliate-js (all formats, PDF through its PDF.js adapter).
// foliate-js lives in public/foliate-js and is loaded at runtime, so this only runs in a browser.

export interface BookMeta {
  title: string
  author: string
  cover?: Blob
  /** Plain-text summary, '' when the book has none. */
  description: string
}

type LangMap = string | Record<string, string> | undefined
type Contributor = string | { name?: LangMap } | undefined

interface FoliateBook {
  metadata?: { title?: LangMap; author?: Contributor | Contributor[]; description?: LangMap }
  getCover?: () => Promise<Blob | null>
  destroy?: () => void
}

export const foliateUrl = (file: string) => new URL(`foliate-js/${file}`, document.baseURI).href

export async function makeBook(file: File): Promise<FoliateBook> {
  const { makeBook } = await import(/* @vite-ignore */ foliateUrl('view.js'))
  return makeBook(file)
}

const lang = (x: LangMap): string => {
  if (!x) return ''
  if (typeof x === 'string') return x
  return x.en ?? Object.values(x)[0] ?? ''
}

const contributor = (c: Contributor): string => (typeof c === 'string' ? c : lang(c?.name))

export function formatAuthor(a: Contributor | Contributor[]): string {
  const list = (Array.isArray(a) ? a : [a]).map(contributor).filter(Boolean)
  return new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(list)
}

export async function readMeta(file: File): Promise<BookMeta> {
  const book = await makeBook(file)
  try {
    const title = lang(book.metadata?.title).trim()
    const author = formatAuthor(book.metadata?.author).trim()
    let cover: Blob | undefined
    try {
      const raw = await book.getCover?.()
      if (raw) cover = await thumbnail(raw)
    } catch {
      // No usable cover; the library draws one.
    }
    return { title, author, cover, description: plainText(lang(book.metadata?.description)) }
  } finally {
    book.destroy?.()
  }
}

/** Only the summary, for books added before summaries were kept. */
export async function readDescription(file: File): Promise<string> {
  const book = await makeBook(file)
  try {
    return plainText(lang(book.metadata?.description))
  } finally {
    book.destroy?.()
  }
}

const BLOCKS = new Set(['P', 'DIV', 'BR', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'SECTION'])

/**
 * Book summaries are often HTML (sometimes escaped twice). Keep the words and the paragraph
 * breaks, drop the markup; never render it, so a book can't inject anything into the app.
 */
export function plainText(raw: string | undefined): string {
  if (!raw) return ''
  let text = raw
  for (let i = 0; i < 2 && /<[a-z!/]|&[#a-z0-9]+;/i.test(text); i++) {
    const doc = new DOMParser().parseFromString(text, 'text/html')
    const parts: string[] = []
    const walk = (n: Node) => {
      if (n.nodeType === Node.TEXT_NODE) parts.push(n.textContent ?? '')
      else if (n.nodeType === Node.ELEMENT_NODE) {
        const tag = (n as Element).tagName
        if (tag === 'SCRIPT' || tag === 'STYLE') return
        if (BLOCKS.has(tag)) parts.push('\n')
        n.childNodes.forEach(walk)
        if (BLOCKS.has(tag)) parts.push('\n')
      }
    }
    walk(doc.body)
    text = parts.join('')
  }
  return text
    .split(/\n\s*\n|\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n')
}

/** Scale a cover down to a small JPEG for the library grid. */
export async function thumbnail(img: Blob, width = 360): Promise<Blob> {
  const bmp = await createImageBitmap(img)
  const scale = Math.min(1, width / bmp.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.85),
  )
}
