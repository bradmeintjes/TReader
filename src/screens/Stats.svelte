<script lang="ts">
  import { onMount } from 'svelte'
  import Cover from '../components/Cover.svelte'
  import ScreenHeader from '../components/ScreenHeader.svelte'
  import { books as booksDb, readingDays, type BookRecord, type ReadingDay } from '../lib/db'
  import { changeLabel, duration, periodStats, streak, type Period } from '../lib/stats'

  let period = $state<Period>('week')
  let days = $state<ReadingDay[]>([])
  let all = $state<BookRecord[]>([])
  let loaded = $state(false)
  const now = new Date()

  onMount(async () => {
    ;[days, all] = await Promise.all([readingDays.all(), booksDb.all()])
    loaded = true
  })

  let s = $derived(periodStats(days, all, period, now))
  let run = $derived(streak(days, now))
  let max = $derived(Math.max(1, ...s.bars.map((b) => b.value)))
  let byId = $derived(new Map(all.map((b) => [b.id, b])))
  const word = { week: 'this week', month: 'this month', year: 'this year' } as const
  const heading = { week: 'THIS WEEK BY BOOK', month: 'THIS MONTH BY BOOK', year: 'THIS YEAR BY BOOK' } as const
</script>

<div class="screen stats">
  <ScreenHeader title="Reading stats" />

  <div class="seg" role="radiogroup" aria-label="Period">
    {#each ['week', 'month', 'year'] as const as p (p)}
      <button role="radio" aria-checked={period === p} onclick={() => (period = p)}>
        {p[0].toUpperCase() + p.slice(1)}
      </button>
    {/each}
  </div>

  {#if loaded}
    <div class="total">
      <p class="big" data-testid="stats-total">{duration(s.ms)}</p>
      <p class="sub">
        {word[period]}{#if s.ms || s.change}{' · '}<span class:up={s.change > 0}>{changeLabel(s.change, period)}</span>{/if}
      </p>
    </div>

    <div class="chart" class:dense={s.bars.length > 12} role="img" aria-label="Reading time {word[period]}, by {period === 'year' ? 'month' : 'day'}">
      {#each s.bars as b, i (i)}
        <div class="col" data-testid="stats-bar">
          {#if s.bars.length <= 12 && b.value > 0}<span class="num">{b.value}</span>{/if}
          <span class="bar" class:current={b.current} style:height="{(b.value / max) * 100}%"></span>
          <span class="lab" class:current={b.current}>
            {s.bars.length > 12 ? ((i + 1) % 5 === 0 || i === 0 ? b.label : '') : b.label}
          </span>
        </div>
      {/each}
    </div>
    <p class="unit">{s.unit === 'h' ? 'Hours per month' : 'Minutes per day'}</p>

    <div class="tiles">
      <div class="tile"><span class="n" data-testid="stats-pages">{s.pages}</span><span class="t">Pages read</span></div>
      <div class="tile">
        <span class="n" data-testid="stats-finished">{s.finished}</span><span class="t">{s.finished === 1 ? 'Book finished' : 'Books finished'}</span>
      </div>
      <div class="tile">
        <span class="n" data-testid="stats-streak">{run} {run === 1 ? 'day' : 'days'}</span><span class="t">Reading streak</span>
      </div>
      <div class="tile"><span class="n" data-testid="stats-average">{duration(s.averageSessionMs)}</span><span class="t">Average session</span></div>
    </div>

    <h2>{heading[period]}</h2>
    {#if s.byBook.length}
      <div class="card-list">
        {#each s.byBook as row (row.bookId)}
          {@const book = byId.get(row.bookId)}
          <div class="book" data-testid="stats-book">
            {#if book}<span class="cover"><Cover {book} small /></span>{/if}
            <span class="title">{book?.title ?? 'Removed book'}</span>
            <span class="time">{duration(row.ms)}</span>
          </div>
        {/each}
      </div>
    {:else}
      <p class="empty">Time spent reading shows up here. It stays on your phone.</p>
    {/if}
  {/if}
</div>

<style>
  .stats {
    gap: 14px;
  }
  .seg {
    display: flex;
    padding: 3px;
    border-radius: 12px;
    background: var(--ui-chip);
  }
  .seg button {
    flex: 1;
    height: 36px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: var(--ui-muted);
    font-size: 14px;
    font-weight: 600;
  }
  .seg button[aria-checked='true'] {
    background: var(--ui-surface);
    color: var(--ui-text);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
  }
  .total p {
    margin: 0;
  }
  .big {
    font-size: 32px;
    font-weight: 800;
    letter-spacing: -0.01em;
  }
  .sub {
    font-size: 13px;
    color: var(--ui-muted);
  }
  .sub .up {
    color: var(--ui-accent);
    font-weight: 600;
  }
  .chart {
    height: 160px;
    display: flex;
    align-items: stretch;
    gap: 12px;
    padding: 0 4px;
  }
  .chart.dense {
    gap: 2px;
  }
  .col {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    gap: 4px;
  }
  .num {
    font-size: 11px;
    color: var(--ui-muted);
  }
  .bar {
    width: 100%;
    min-height: 2px;
    border-radius: 6px 6px 2px 2px;
    background: color-mix(in srgb, var(--ui-accent) 40%, transparent);
  }
  .dense .bar {
    border-radius: 2px;
  }
  .bar.current {
    background: var(--ui-accent);
  }
  .lab {
    height: 16px;
    font-size: 12px;
    font-weight: 600;
    color: var(--ui-muted);
  }
  .lab.current {
    color: var(--ui-text);
    font-weight: 800;
  }
  .dense .lab {
    font-size: 10px;
    overflow: visible;
    white-space: nowrap;
  }
  .unit {
    margin: -8px 4px 0;
    font-size: 11px;
    color: var(--ui-muted);
  }
  .tiles {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .tile {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 14px;
    border-radius: 14px;
    background: var(--ui-surface);
    border: 1px solid var(--ui-line);
  }
  .n {
    font-size: 22px;
    font-weight: 800;
  }
  .t {
    font-size: 13px;
    color: var(--ui-muted);
  }
  h2 {
    margin: 6px 4px 0;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--ui-muted);
  }
  .card-list {
    border-radius: 14px;
    background: var(--ui-surface);
    border: 1px solid var(--ui-line);
    overflow: hidden;
  }
  .book {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 14px;
    border-top: 1px solid var(--ui-line);
  }
  .book:first-child {
    border-top: none;
  }
  .cover {
    width: 36px;
    flex-shrink: 0;
  }
  .title {
    flex: 1;
    min-width: 0;
    font-family: var(--font-book);
    font-weight: 700;
    font-size: 16px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .time {
    font-size: 14px;
    color: var(--ui-muted);
    flex-shrink: 0;
  }
  .empty {
    margin: 0 4px;
    font-size: 14px;
    color: var(--ui-muted);
  }
</style>
