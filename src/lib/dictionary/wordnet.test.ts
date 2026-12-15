import { describe, expect, it } from 'vitest'
import { textSource } from './dictionary.svelte'
import { baseForms, lookup, normalize, parseData, parseIndex } from './wordnet'

const files = import.meta.glob('../../../public/dictionary-demo/*', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const demo = textSource(async (name) => files[`../../../public/dictionary-demo/${name}`])

describe('WordNet lines', () => {
  it('reads synset offsets from an index line, most common first', () => {
    expect(parseIndex('fixed a 4 4 ! & ^ + 4 4 00743800 01568996 01063099 00348809  ')).toEqual({
      lemma: 'fixed',
      offsets: [743800, 1568996, 1063099, 348809],
    })
    expect(parseIndex('  1 This software and database')).toBeNull()
  })

  it('splits a gloss into definition, examples and synonyms', () => {
    const s = parseData(
      '00000435 00 s 02 beneficial 0 good 0 003 & 00064738 a 0000 | promoting or enhancing well-being; "an arms limitation agreement beneficial to all countries"; "the experience was good for her"  ',
      'good',
    )
    expect(s).toEqual({
      definition: 'promoting or enhancing well-being',
      examples: ['an arms limitation agreement beneficial to all countries', 'the experience was good for her'],
      synonyms: ['beneficial'],
    })
  })
})

describe('word forms', () => {
  it('cleans up a tapped word', () => {
    expect(normalize('“Wife,')).toBe('wife')
    expect(normalize("Bennet's")).toBe('bennet')
    expect(normalize('  Netherfield Park ')).toBe('netherfield_park')
    expect(normalize('…')).toBe('')
  })

  it('finds base forms by WordNet rules and the commonest irregular forms', () => {
    expect(baseForms('fixed', 'verb')).toEqual(expect.arrayContaining(['fixed', 'fix']))
    expect(baseForms('families', 'noun')).toContain('family')
    expect(baseForms('ran', 'verb')).toContain('run')
    expect(baseForms('running', 'verb')).toContain('run')
    expect(baseForms('children', 'noun')).toContain('child')
  })
})

describe('lookup', () => {
  it('puts the word itself first, then its base form', async () => {
    const entries = await lookup(demo, 'fixed')
    expect(entries.map((e) => [e.lemma, e.pos])).toEqual([
      ['fixed', 'adj'],
      ['fix', 'verb'],
    ])
    expect(entries[0].senses[0].definition).toBe('(of a number) having a fixed and unchanging value')
    expect(entries[0].senses.length).toBeLessThanOrEqual(5)
  })

  it('finds irregular and inflected forms', async () => {
    expect((await lookup(demo, 'ran')).map((e) => e.lemma)).toContain('run')
    expect((await lookup(demo, 'daughters.')).map((e) => [e.lemma, e.pos])).toEqual([['daughter', 'noun']])
    expect((await lookup(demo, 'Wife,'))[0].senses[0].definition).toBe('a married woman; a man\'s partner in marriage')
  })

  it('returns nothing for words it does not know', async () => {
    expect(await lookup(demo, 'Netherfield')).toEqual([])
    expect(await lookup(demo, '')).toEqual([])
  })
})
