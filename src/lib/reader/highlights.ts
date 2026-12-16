// Highlight colours, how highlights are drawn over the page, and the tracker's filters.
import type { HighlightColor, HighlightRecord } from '../db'

export const HIGHLIGHT_COLORS: HighlightColor[] = ['yellow', 'green', 'blue', 'pink']

/** Swatch = the toolbar and tracker colour; ink = what is laid over the text. */
export const COLOR_STYLE: Record<HighlightColor, { swatch: string; ink: string; name: string }> = {
  yellow: { swatch: '#F6DC8A', ink: '#F2C230', name: 'Yellow' },
  green: { swatch: '#BFE3C9', ink: '#5FBF83', name: 'Green' },
  blue: { swatch: '#C8DAF5', ink: '#6FA3EC', name: 'Blue' },
  pink: { swatch: '#F5C6D3', ink: '#EE86A8', name: 'Pink' },
}

export type HighlightFilter = 'all' | 'notes' | HighlightColor

export function filterHighlights(list: HighlightRecord[], f: HighlightFilter): HighlightRecord[] {
  if (f === 'all') return list
  if (f === 'notes') return list.filter((h) => !!h.note?.trim())
  return list.filter((h) => h.color === f)
}

/** Reading order: by page, then by when it was made. */
export function inReadingOrder(list: HighlightRecord[]): HighlightRecord[] {
  return [...list].sort((a, b) => a.page - b.page || a.createdAt - b.createdAt)
}

/** "Chapter 3 · page 11" */
export function highlightWhere(h: Pick<HighlightRecord, 'chapter' | 'page'>): string {
  return [h.chapter, h.page ? `page ${h.page}` : ''].filter(Boolean).join(' · ')
}

const SVG = 'http://www.w3.org/2000/svg'

interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/**
 * foliate-js draw function: soft colour behind each line of the range, and a small note
 * mark after the last line when the highlight has a note.
 */
/** Distance from the bottom of a highlighted line to its note underline. */
export const NOTE_GAP = 1.5

export function drawHighlight(rects: Rect[], opts: { color?: HighlightColor; note?: boolean } = {}): SVGGElement {
  const style = COLOR_STYLE[opts.color ?? 'yellow'] ?? COLOR_STYLE.yellow
  const g = document.createElementNS(SVG, 'g') as SVGGElement
  g.setAttribute('data-highlight', opts.color ?? 'yellow')
  const fill = document.createElementNS(SVG, 'g')
  fill.setAttribute('fill', style.ink)
  fill.style.opacity = 'var(--hl-opacity, .38)'
  fill.style.mixBlendMode = 'var(--hl-blend, multiply)'
  for (const { left, top, height, width } of rects) {
    const r = document.createElementNS(SVG, 'rect')
    r.setAttribute('x', String(left))
    r.setAttribute('y', String(top))
    r.setAttribute('height', String(height))
    r.setAttribute('width', String(width))
    fill.append(r)
  }
  g.append(fill)
  if (opts.note && rects.length) {
    // A dashed underline under every line of the highlight. It stays inside the
    // highlighted words' own width, in the gap under the line, so it never covers text.
    const mark = document.createElementNS(SVG, 'g')
    mark.setAttribute('data-note-mark', '')
    mark.setAttribute('stroke', style.ink)
    mark.setAttribute('stroke-width', '2')
    mark.setAttribute('stroke-dasharray', '3 2.5')
    mark.setAttribute('fill', 'none')
    for (const { left, top, height, width } of rects) {
      if (width < 2) continue
      const y = top + height + NOTE_GAP
      const line = document.createElementNS(SVG, 'path')
      line.setAttribute('d', `M${left + 1} ${y}H${left + width - 1}`)
      mark.append(line)
    }
    g.append(mark)
  }
  return g
}
