import { describe, expect, it } from 'vitest'
import { drawHighlight, NOTE_GAP } from './highlights'

const rects = [
  { left: 120, top: 100, height: 24, width: 200 },
  { left: 20, top: 136, height: 24, width: 90 },
]

/** Every underline segment as [x1, x2, y]. */
function segments(g: SVGGElement): number[][] {
  return [...g.querySelectorAll('[data-note-mark] path')].map((p) => {
    const m = /^M([\d.]+) ([\d.]+)H([\d.]+)$/.exec(p.getAttribute('d')!)!
    return [Number(m[1]), Number(m[3]), Number(m[2])]
  })
}

describe('drawHighlight note mark', () => {
  it('is absent without a note', () => {
    expect(drawHighlight(rects, { color: 'pink' }).querySelector('[data-note-mark]')).toBeNull()
  })

  it('underlines each line within the highlighted words, just below them', () => {
    const segs = segments(drawHighlight(rects, { color: 'pink', note: true }))
    expect(segs).toHaveLength(rects.length)
    segs.forEach(([x1, x2, y], i) => {
      const r = rects[i]
      // Never wider than the highlight, so it can't run into the next word.
      expect(x1).toBeGreaterThanOrEqual(r.left)
      expect(x2).toBeLessThanOrEqual(r.left + r.width)
      // Below the line's text and well clear of the next line.
      expect(y).toBe(r.top + r.height + NOTE_GAP)
      expect(y).toBeLessThan((rects[i + 1]?.top ?? Infinity))
    })
  })
})
