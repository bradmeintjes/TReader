import { describe, expect, it } from 'vitest'
import { buildChapters, chapterAt, flattenToc, pagesLeftLabel, sectionStarts } from './chapters'

describe('sectionStarts', () => {
  it('counts 1,500-byte pages and skips non-linear sections', () => {
    const { starts, total } = sectionStarts(
      [{ size: 1000, linear: 'no' }, { size: 3000 }, { size: 4500 }, { size: 1500 }],
      false,
    )
    expect(total).toBe(6)
    expect(starts).toEqual([1, 1, 3, 6])
  })

  it('uses real pages for fixed layout', () => {
    expect(sectionStarts([{}, {}, {}], true)).toEqual({ starts: [1, 2, 3], total: 3 })
  })
})

describe('chapters', () => {
  const starts = [1, 1, 3, 6]
  const entries = [
    { label: 'One', href: 'a', depth: 0, index: 1 },
    { label: 'One, part 2', href: 'a#x', depth: 1, index: 1 },
    { label: 'Two', href: 'b', depth: 0, index: 2 },
    { label: 'Three', href: 'c', depth: 0, index: 3 },
    { label: 'Broken', href: 'zz', depth: 0, index: -1 },
  ]
  const chapters = buildChapters(entries, starts, 6)

  it('gives each chapter a page range', () => {
    expect(chapters.map((c) => [c.label, c.start, c.end])).toEqual([
      ['One', 1, 2],
      ['One, part 2', 1, 2],
      ['Two', 3, 5],
      ['Three', 6, 6],
    ])
  })

  it('finds the chapter for a page and the pages left', () => {
    expect(chapterAt(chapters, 4)?.label).toBe('Two')
    expect(pagesLeftLabel(chapterAt(chapters, 4), 4)).toBe('1 page left in chapter')
    expect(pagesLeftLabel(chapterAt(chapters, 3), 3)).toBe('2 pages left in chapter')
    expect(pagesLeftLabel(chapterAt(chapters, 6), 6)).toBe('Last page in chapter')
  })

  it('flattens a nested TOC', () => {
    const flat = flattenToc([{ label: ' A ', href: 'a', subitems: [{ label: 'A1', href: 'a1' }] }, { label: 'B' }])
    expect(flat).toEqual([
      { label: 'A', href: 'a', depth: 0 },
      { label: 'A1', href: 'a1', depth: 1 },
    ])
  })
})
