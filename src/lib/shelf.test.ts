import { describe, expect, it } from 'vitest'
import type { BookRecord } from './db'
import { bookStatus, inSeriesOrder, seriesLine, shelfItems, sortBooks, upNext } from './shelf'

let n = 0
const book = (p: Partial<BookRecord>): BookRecord => ({
  id: `b${++n}`,
  title: 'Untitled',
  author: '',
  format: 'epub',
  size: 1,
  file: 'x',
  addedAt: 0,
  progress: 0,
  ...p,
})

const pride = book({ title: 'Pride and Prejudice', author: 'Jane Austen', addedAt: 1, openedAt: 50, progress: 0.2 })
const dracula = book({ title: 'Dracula', author: 'Bram Stoker', addedAt: 3, progress: 0.6 })
const machine = book({ title: 'The Time Machine', author: 'H. G. Wells', addedAt: 2, openedAt: 90, finished: true })
const all = [pride, dracula, machine]
const titles = (bs: BookRecord[]) => bs.map((b) => b.title)

describe('sortBooks', () => {
  it('orders by recently read, added, title (ignoring "The"), author surname and progress', () => {
    expect(titles(sortBooks(all, 'recent'))).toEqual(['The Time Machine', 'Pride and Prejudice', 'Dracula'])
    expect(titles(sortBooks(all, 'added'))).toEqual(['Dracula', 'The Time Machine', 'Pride and Prejudice'])
    expect(titles(sortBooks(all, 'title'))).toEqual(['Dracula', 'Pride and Prejudice', 'The Time Machine'])
    expect(titles(sortBooks(all, 'author'))).toEqual(['Pride and Prejudice', 'Dracula', 'The Time Machine'])
    expect(titles(sortBooks(all, 'progress'))).toEqual(['The Time Machine', 'Dracula', 'Pride and Prejudice'])
  })
})

describe('series', () => {
  const s1 = book({ title: 'A Study in Scarlet', author: 'Conan Doyle', series: 'Holmes', seriesIndex: 1, finished: true, addedAt: 10 })
  const s3 = book({ title: 'The Adventures', author: 'Conan Doyle', series: 'Holmes', seriesIndex: 3, addedAt: 12 })
  const s2 = book({ title: 'The Sign of the Four', author: 'Conan Doyle', series: 'Holmes', seriesIndex: 2, progress: 0.4, addedAt: 11 })
  const lone = book({ title: 'Lonely', series: 'Solo', addedAt: 13 })

  it('stacks a series of two or more where its first book would be, in reading order', () => {
    const items = shelfItems([pride, s3, s1, lone, s2], 'added', true)
    expect(items.map((i) => (i.kind === 'book' ? i.book.title : `[${i.name}]`))).toEqual(['Lonely', '[Holmes]', 'Pride and Prejudice'])
    const stack = items[1]
    expect(stack.kind === 'series' && titles(stack.books)).toEqual(['A Study in Scarlet', 'The Sign of the Four', 'The Adventures'])
  })

  it('shows every book when grouping is off', () => {
    expect(shelfItems([s1, s2, s3], 'title', false).every((i) => i.kind === 'book')).toBe(true)
  })

  it('picks the book to read next and describes the series', () => {
    expect(upNext([s3, s1, s2])?.title).toBe('The Sign of the Four')
    expect(upNext([s1, { ...s2, progress: 0 }, s3])?.title).toBe('The Sign of the Four')
    expect(upNext([s1])).toBeUndefined()
    expect(seriesLine([s1, s2, s3])).toBe('Conan Doyle · 3 books · 1 finished')
    expect(titles(inSeriesOrder([book({ title: 'B' }), book({ title: 'A', seriesIndex: 1 })]))).toEqual(['A', 'B'])
  })

  it('says how far each book is', () => {
    expect(bookStatus(s1)).toBe('Finished')
    expect(bookStatus(s2)).toBe('40%')
    expect(bookStatus(s3)).toBe('Not started')
  })
})
