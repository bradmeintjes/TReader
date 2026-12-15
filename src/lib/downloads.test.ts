import { describe, expect, it } from 'vitest'
import { finishedMessage } from './downloads.svelte'

describe('finishedMessage', () => {
  const b = (title: string, duplicate = false) => ({ title, duplicate })
  it('names a single book', () => {
    expect(finishedMessage([b('Emma')])).toBe('Emma is in your library.')
    expect(finishedMessage([b('Emma', true)])).toBe('Emma is already in your library.')
  })
  it('counts several books from one torrent', () => {
    expect(finishedMessage([b('Emma'), b('Persuasion'), b('Sanditon')])).toBe('3 books are in your library.')
    expect(finishedMessage([b('Emma'), b('Persuasion', true)])).toBe('1 book is in your library. 1 was already there.')
    expect(finishedMessage([b('Emma', true), b('Persuasion', true)])).toBe('All 2 books are already in your library.')
  })
})
