import { describe, expect, it } from 'vitest'
import type { ReadingDay } from './db'
import { IDLE_MS, ReadingClock, changeLabel, dayKey, duration, periodRange, periodStats, streak } from './stats'

const day = (d: string, bookId: string, min: number, extra: Partial<ReadingDay> = {}): ReadingDay => ({
  id: `${d}|${bookId}`, day: d, bookId, ms: min * 60_000, pages: 0, sessions: 1, ...extra,
})
// Sunday 20 December 2026, evening.
const now = new Date(2026, 11, 20, 21, 0)

describe('periods', () => {
  it('weeks start on Monday; months and years are calendar ones', () => {
    const w = periodRange('week', now)
    expect([dayKey(w.start), dayKey(w.end)]).toEqual(['2026-12-14', '2026-12-21'])
    const lastWeek = periodRange('week', now, 1)
    expect(dayKey(lastWeek.start)).toBe('2026-12-07')
    expect(dayKey(periodRange('month', now).start)).toBe('2026-12-01')
    expect(dayKey(periodRange('month', now, 1).start)).toBe('2026-11-01')
    expect(dayKey(periodRange('year', now).end)).toBe('2027-01-01')
  })
})

describe('periodStats', () => {
  const days = [
    day('2026-12-14', 'pp', 22, { pages: 10 }),
    day('2026-12-16', 'pp', 18, { pages: 8, sessions: 2 }),
    day('2026-12-20', 'dr', 37, { pages: 15 }),
    day('2026-12-20', 'pp', 5),
    day('2026-12-09', 'pp', 50), // last week
    day('2026-11-30', 'dr', 30), // last month
  ]

  it('adds up the week, day by day, against last week', () => {
    const s = periodStats(days, [{ finishedAt: new Date(2026, 11, 15).getTime() }, { finishedAt: new Date(2026, 10, 2).getTime() }, {}], 'week', now)
    expect(s.ms).toBe(82 * 60_000)
    expect(s.change).toBe(32 * 60_000)
    expect(s.pages).toBe(33)
    expect(s.sessions).toBe(5)
    expect(Math.round(s.averageSessionMs / 60_000)).toBe(16)
    expect(s.finished).toBe(1)
    expect(s.bars.map((b) => b.value)).toEqual([22, 0, 18, 0, 0, 0, 42])
    expect(s.bars.map((b) => b.label).join('')).toBe('MTWTFSS')
    expect(s.bars.findIndex((b) => b.current)).toBe(6)
    expect(s.byBook).toEqual([{ bookId: 'pp', ms: 45 * 60_000 }, { bookId: 'dr', ms: 37 * 60_000 }])
  })

  it('months have a bar per day, years a bar per month in hours', () => {
    const m = periodStats(days, [], 'month', now)
    expect(m.bars).toHaveLength(31)
    expect(m.ms).toBe(132 * 60_000)
    const y = periodStats(days, [], 'year', now)
    expect(y.unit).toBe('h')
    expect(y.bars[11].value).toBe(2.2)
    expect(y.bars[10].value).toBe(0.5)
  })
})

describe('streak', () => {
  it('counts days in a row up to today, or up to yesterday before today starts', () => {
    const days = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].map((d) => day(d, 'pp', 10))
    expect(streak(days, now)).toBe(4)
    expect(streak(days.slice(0, 3), now)).toBe(3)
    expect(streak(days.slice(0, 2), now)).toBe(0)
    expect(streak([day('2026-12-20', 'pp', 0.5)], now)).toBe(0)
  })
})

describe('labels', () => {
  it('formats durations and changes', () => {
    expect(duration(0)).toBe('0 min')
    expect(duration(35 * 60_000)).toBe('35 min')
    expect(duration(252 * 60_000)).toBe('4 h 12 m')
    expect(changeLabel(35 * 60_000, 'week')).toBe('35 min more than last week')
    expect(changeLabel(-90 * 60_000, 'month')).toBe('1 h 30 m less than last month')
    expect(changeLabel(10_000, 'year')).toBe('same as last year')
  })
})

describe('ReadingClock', () => {
  it('counts time between page turns, caps idle gaps, and counts new pages once', async () => {
    let t = new Date(2026, 11, 20, 10, 0).getTime()
    const saved: [string, { ms: number; pages: number; sessions: number }][] = []
    const clock = new ReadingClock(async (d, add) => void saved.push([d, add]), () => t)
    clock.start(10)
    t += 30_000
    clock.activity(11)
    t += 40_000
    clock.activity(12)
    t += 30_000
    clock.activity(11) // back a page
    t += 30 * 60_000 // left the phone on the table
    clock.activity(12)
    await clock.stop()
    expect(saved).toEqual([['2026-12-20', { ms: 30_000 + 40_000 + 30_000 + IDLE_MS, pages: 2, sessions: 1 }]])
  })

  it('splits reading across midnight', async () => {
    let t = new Date(2026, 11, 20, 23, 59).getTime()
    const saved: [string, number][] = []
    const clock = new ReadingClock(async (d, add) => void saved.push([d, add.sessions]), () => t)
    clock.start(1)
    t += 60_000
    clock.activity(2)
    t += 60_000
    clock.activity(3)
    await clock.stop()
    expect(saved.map((s) => s[0])).toEqual(['2026-12-20', '2026-12-21'])
  })
})
