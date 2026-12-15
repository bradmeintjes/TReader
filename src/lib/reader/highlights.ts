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
  const last = rects[rects.length - 1]
  if (opts.note && last) {
    // A small page with a folded corner, just after the last line.
    const x = last.left + last.width + 4
    const y = last.top + Math.max(0, (last.height - 12) / 2)
    const mark = document.createElementNS(SVG, 'path')
    mark.setAttribute('d', `M${x} ${y}h6l4 4v8h-10z`)
    mark.setAttribute('fill', 'none')
    mark.setAttribute('stroke', style.ink)
    mark.setAttribute('stroke-width', '1.5')
    mark.setAttribute('stroke-linejoin', 'round')
    mark.setAttribute('data-note-mark', '')
    g.append(mark)
  }
  return g
}
