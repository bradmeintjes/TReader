// Title, author and cover, read with foliate-js (all formats, PDF through its PDF.js adapter).
// foliate-js lives in public/foliate-js and is loaded at runtime, so this only runs in a browser.

export interface BookMeta {
  title: string
  author: string
  cover?: Blob
}

type LangMap = string | Record<string, string> | undefined
type Contributor = string | { name?: LangMap } | undefined

interface FoliateBook {
  metadata?: { title?: LangMap; author?: Contributor | Contributor[] }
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
    return { title, author, cover }
  } finally {
    book.destroy?.()
  }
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
