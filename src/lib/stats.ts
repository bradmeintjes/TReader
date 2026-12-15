// Reading stats: time read per day and per book, kept on the phone. The reader runs a
// ReadingClock; the stats screen adds the days up with the functions below.
import type { BookRecord, ReadingDay } from './db'

export type Period = 'week' | 'month' | 'year'

/** A gap longer than this between page turns counts as stepping away. */
export const IDLE_MS = 2 * 60_000
/** A reading day counts towards a streak from this much time. */
export const STREAK_MIN_MS = 60_000

const pad = (n: number) => String(n).padStart(2, '0')

/** Local date as YYYY-MM-DD. */
export function dayKey(t: number | Date): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export interface Range {
  start: Date
  /** Exclusive. */
  end: Date
}

/** The week (Monday first), month or year holding `now`, or `back` periods before it. */
export function periodRange(period: Period, now: Date, back = 0): Range {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (period === 'week') {
    const monday = addDays(d, -((d.getDay() + 6) % 7) - 7 * back)
    return { start: monday, end: addDays(monday, 7) }
  }
  if (period === 'month') {
    const start = new Date(d.getFullYear(), d.getMonth() - back, 1)
    return { start, end: new Date(start.getFullYear(), start.getMonth() + 1, 1) }
  }
  const start = new Date(d.getFullYear() - back, 0, 1)
  return { start, end: new Date(start.getFullYear() + 1, 0, 1) }
}

const inRange = (day: string, r: Range) => day >= dayKey(r.start) && day < dayKey(r.end)

export interface Bar {
  label: string
  /** Minutes (week, month) or hours (year). */
  value: number
  current: boolean
}

export interface PeriodStats {
  ms: number
  /** Change from the period before, in ms (positive = more). */
  change: number
  pages: number
  sessions: number
  averageSessionMs: number
  finished: number
  bars: Bar[]
  /** Unit of the bar values. */
  unit: 'min' | 'h'
  byBook: { bookId: string; ms: number }[]
}

export function periodStats(days: ReadingDay[], books: Pick<BookRecord, 'finishedAt'>[], period: Period, now: Date): PeriodStats {
  const r = periodRange(period, now)
  const prev = periodRange(period, now, 1)
  const these = days.filter((d) => inRange(d.day, r))
  const sum = (xs: ReadingDay[], f: (d: ReadingDay) => number) => xs.reduce((a, d) => a + f(d), 0)
  const ms = sum(these, (d) => d.ms)
  const sessions = sum(these, (d) => d.sessions)
  const today = dayKey(now)

  const perBook = new Map<string, number>()
  for (const d of these) perBook.set(d.bookId, (perBook.get(d.bookId) ?? 0) + d.ms)

  const msOn = (pred: (day: string) => boolean) => sum(these.filter((d) => pred(d.day)), (d) => d.ms)
  let bars: Bar[]
  if (period === 'week') {
    bars = Array.from({ length: 7 }, (_, i) => {
      const day = dayKey(addDays(r.start, i))
      return { label: 'MTWTFSS'[i], value: Math.round(msOn((x) => x === day) / 60_000), current: day === today }
    })
  } else if (period === 'month') {
    const n = Math.round((r.end.getTime() - r.start.getTime()) / 86_400_000)
    bars = Array.from({ length: n }, (_, i) => {
      const day = dayKey(addDays(r.start, i))
      return { label: String(i + 1), value: Math.round(msOn((x) => x === day) / 60_000), current: day === today }
    })
  } else {
    bars = Array.from({ length: 12 }, (_, i) => {
      const prefix = `${r.start.getFullYear()}-${pad(i + 1)}`
      return {
        label: 'JFMAMJJASOND'[i],
        value: Math.round((msOn((x) => x.startsWith(prefix)) / 3_600_000) * 10) / 10,
        current: now.getMonth() === i,
      }
    })
  }

  return {
    ms,
    change: ms - sum(days.filter((d) => inRange(d.day, prev)), (d) => d.ms),
    pages: sum(these, (d) => d.pages),
    sessions,
    averageSessionMs: sessions ? ms / sessions : 0,
    finished: books.filter((b) => b.finishedAt && inRange(dayKey(b.finishedAt), r)).length,
    bars,
    unit: period === 'year' ? 'h' : 'min',
    byBook: [...perBook].map(([bookId, t]) => ({ bookId, ms: t })).filter((b) => b.ms >= 30_000).sort((a, b) => b.ms - a.ms),
  }
}

/** Days in a row with some reading, ending today (or yesterday, if today hasn't started). */
export function streak(days: ReadingDay[], now: Date): number {
  const total = new Map<string, number>()
  for (const d of days) total.set(d.day, (total.get(d.day) ?? 0) + d.ms)
  const read = (d: Date) => (total.get(dayKey(d)) ?? 0) >= STREAK_MIN_MS
  let d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (!read(d)) d = addDays(d, -1)
  let n = 0
  while (read(d)) {
    n++
    d = addDays(d, -1)
  }
  return n
}

/** "4 h 12 m", "35 min", "0 min" */
export function duration(ms: number): string {
  const min = Math.round(ms / 60_000)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return `${h} h ${pad(min % 60)} m`
}

export const PERIOD_WORD: Record<Period, string> = { week: 'week', month: 'month', year: 'year' }

/** "35 min more than last week" */
export function changeLabel(change: number, period: Period): string {
  const word = PERIOD_WORD[period]
  if (Math.abs(change) < 60_000) return `same as last ${word}`
  return `${duration(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than last ${word}`
}

/**
 * Counts reading time while a book is open: the time between page turns, but no more than
 * IDLE_MS for any one gap (a phone left on the table isn't reading). Pages count forward
 * turns onto new pages.
 */
export class ReadingClock {
  private last = 0
  private pending = { ms: 0, pages: 0, sessions: 0 }
  private highest = 0
  private day = ''
  private started = false

  constructor(
    private save: (day: string, add: { ms: number; pages: number; sessions: number }) => Promise<void>,
    private now: () => number = Date.now,
  ) {}

  /** The book opened (or came back into view) at this page. */
  start(page: number) {
    this.last = this.now()
    this.highest = Math.max(this.highest, page)
    this.day = dayKey(this.last)
    if (!this.started) {
      this.started = true
      this.pending.sessions++
    }
  }

  /** A page turn or other sign of reading. */
  activity(page?: number) {
    const t = this.now()
    if (!this.last) return this.start(page ?? 0)
    if (dayKey(t) !== this.day) {
      // Midnight: what came before belongs to yesterday.
      void this.flush()
      this.day = dayKey(t)
      this.pending.sessions++
    }
    this.pending.ms += Math.min(t - this.last, IDLE_MS)
    this.last = t
    if (page && page > this.highest) {
      this.pending.pages += page - this.highest > 3 ? 1 : page - this.highest
      this.highest = page
    }
  }

  /** The book closed or the app went to the background. */
  stop() {
    if (this.last) this.activity()
    this.last = 0
    return this.flush()
  }

  async flush() {
    const p = this.pending
    if (!p.ms && !p.pages && !p.sessions) return
    this.pending = { ms: 0, pages: 0, sessions: 0 }
    await this.save(this.day || dayKey(this.now()), p)
  }
}
