// Reading WordNet's index and data lines, and finding a word's dictionary form ("ran" ->
// "run", "fixed" -> "fixed" and "fix"). The files themselves are read by a Source: the
// Android plugin on the phone, a small demo set in the browser.

export type Pos = 'noun' | 'verb' | 'adj' | 'adv'
export const POS_ORDER: Pos[] = ['noun', 'verb', 'adj', 'adv']
export const POS_LABEL: Record<Pos, string> = { noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb' }

export interface Sense {
  definition: string
  examples: string[]
  /** Other words with this meaning. */
  synonyms: string[]
}

export interface Entry {
  lemma: string
  pos: Pos
  senses: Sense[]
}

export interface Source {
  /** The index line whose first field is `lemma`, or null. */
  indexLine(pos: Pos, lemma: string): Promise<string | null>
  /** The data lines at these byte offsets. */
  dataLines(pos: Pos, offsets: number[]): Promise<string[]>
}

/** Synset offsets, most common sense first. */
export function parseIndex(line: string): { lemma: string; offsets: number[] } | null {
  const t = line.trim().split(/\s+/)
  if (t.length < 6) return null
  const count = Number(t[2])
  if (!Number.isInteger(count) || count < 1) return null
  return { lemma: t[0], offsets: t.slice(-count).map(Number) }
}

const clean = (w: string) => w.replace(/\(\w+\)$/, '').replace(/_/g, ' ')

export function parseData(line: string, lemma = ''): Sense | null {
  const bar = line.indexOf(' | ')
  if (bar < 0) return null
  const head = line.slice(0, bar).split(' ')
  const words: string[] = []
  const n = parseInt(head[3], 16)
  for (let i = 0; i < n; i++) words.push(clean(head[4 + i * 2] ?? ''))
  const gloss = line.slice(bar + 3).trim()
  // "definition; more definition; "an example"; "another""
  const firstQuote = gloss.search(/(^|;\s*)"/)
  const definition = (firstQuote < 0 ? gloss : gloss.slice(0, firstQuote)).replace(/[;\s]+$/, '').trim()
  const examples = [...gloss.matchAll(/"([^"]+)"/g)].map((m) => m[1].trim())
  const own = clean(lemma).toLowerCase()
  const synonyms = [...new Set(words.filter((w) => w && w.toLowerCase() !== own))]
  return { definition, examples, synonyms }
}

/** A tapped word as WordNet spells lemmas: lower case, underscores for spaces. */
export function normalize(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[‐-—]/g, '-')
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/'s$/i, '')
    .toLowerCase()
    .replace(/\s+/g, '_')
}

// WordNet's own suffix rules (morphy), in its order.
const RULES: Record<Pos, [string, string][]> = {
  noun: [['s', ''], ['ses', 's'], ['xes', 'x'], ['zes', 'z'], ['ches', 'ch'], ['shes', 'sh'], ['men', 'man'], ['ies', 'y']],
  verb: [['s', ''], ['ies', 'y'], ['es', 'e'], ['es', ''], ['ed', 'e'], ['ed', ''], ['ing', 'e'], ['ing', '']],
  adj: [['er', ''], ['est', ''], ['er', 'e'], ['est', 'e']],
  adv: [],
}

// The commonest irregular forms (WordNet's exception lists aren't in the download).
const VERBS =
  'ran run went go gone go saw see seen see said say made make took take taken take came come knew know known know thought think felt feel found find gave give given give told tell became become left leave brought bring began begin begun begin kept keep held hold stood stand heard hear meant mean met meet paid pay sat sit spoke speak spoken speak lay lie lain lie led lead grew grow grown grow lost lose fell fall fallen fall sent send built build understood understand drew draw drawn draw broke break broken break spent spend rose rise risen rise drove drive driven drive bought buy wore wear worn wear chose choose chosen choose sought seek threw throw thrown throw caught catch dealt deal won win forgot forget forgotten forget ate eat eaten eat wrote write written write rode ride ridden ride sang sing sung sing swam swim swum swim taught teach fought fight flew fly flown fly hid hide hidden hide struck strike shook shake shaken shake stole steal stolen steal bore bear borne bear tore tear torn tear woke wake woken wake was be were be been be is be am be are be had have has have did do done do does do got get gotten get sold sell slept sleep lent lend fed feed fled flee bent bend shone shine sprang spring sprung spring blew blow blown blow forgave forgive forgiven forgive wept weep swore swear sworn swear bound bind beheld behold'
const NOUNS = 'men man women woman children child feet foot teeth tooth mice mouse geese goose people person oxen ox'
const ADJS = 'better good best good worse bad worst bad further far furthest far elder old eldest old'

function pairs(s: string): Map<string, string> {
  const t = s.split(' ')
  const m = new Map<string, string>()
  for (let i = 0; i + 1 < t.length; i += 2) m.set(t[i], t[i + 1])
  return m
}
const IRREGULAR: Record<Pos, Map<string, string>> = { noun: pairs(NOUNS), verb: pairs(VERBS), adj: pairs(ADJS), adv: new Map() }

/** Possible dictionary forms of `word` for one part of speech, likeliest first. */
export function baseForms(word: string, pos: Pos): string[] {
  const out = [word]
  const irregular = IRREGULAR[pos].get(word)
  if (irregular) out.push(irregular)
  for (const [suffix, ending] of RULES[pos]) {
    if (word.length > suffix.length + 1 && word.endsWith(suffix)) out.push(word.slice(0, -suffix.length) + ending)
  }
  // Doubled consonants: "stopped" -> "stop", "running" -> "run".
  if (pos === 'verb' || pos === 'adj') {
    const m = word.match(/^(.*([bdfglmnprt]))\2(ed|ing|er|est)$/)
    if (m) out.push(m[1])
  }
  return [...new Set(out)]
}

/**
 * Everything the dictionary has for a word: one entry per part of speech, the word's own
 * spelling first ("fixed": adjective, then the verb "fix").
 */
export async function lookup(source: Source, raw: string, maxSenses = 5): Promise<Entry[]> {
  const word = normalize(raw)
  if (!word) return []
  const entries: Entry[] = []
  for (const pos of POS_ORDER) {
    for (const lemma of baseForms(word, pos)) {
      const line = await source.indexLine(pos, lemma)
      const idx = line ? parseIndex(line) : null
      if (!idx) continue
      const lines = await source.dataLines(pos, idx.offsets.slice(0, maxSenses))
      const senses = lines.map((l) => parseData(l, idx.lemma)).filter((s): s is Sense => !!s?.definition)
      if (senses.length) entries.push({ lemma: idx.lemma.replace(/_/g, ' '), pos, senses })
      break
    }
  }
  const exact = word.replace(/_/g, ' ')
  return [...entries.filter((e) => e.lemma === exact), ...entries.filter((e) => e.lemma !== exact)]
}
