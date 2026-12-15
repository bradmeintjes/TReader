// Reading stats: time is counted while reading, and the stats screen adds it up.
import { expect, test, type Page } from '@playwright/test'
import { tapPage } from './touch.ts'

async function openStats(page: Page) {
  await page.getByRole('button', { name: 'Settings' }).tap()
  await page.getByRole('button', { name: /^Reading stats/ }).tap()
  await expect(page.getByRole('heading', { name: 'Reading stats' })).toBeVisible()
}

/** Write reading days straight into the app's database, `daysAgo` before today. */
async function seed(page: Page, rows: { daysAgo: number; title: string; min: number; pages: number }[]) {
  await page.evaluate(async (rows) => {
    const open = () =>
      new Promise<IDBDatabase>((resolve) => {
        const req = indexedDB.open('treader')
        req.onsuccess = () => resolve(req.result)
      })
    const db = await open()
    const books: { id: string; title: string }[] = await new Promise((resolve) => {
      const r = db.transaction('books').objectStore('books').getAll()
      r.onsuccess = () => resolve(r.result)
    })
    const tx = db.transaction('reading', 'readwrite')
    for (const row of rows) {
      const d = new Date()
      d.setDate(d.getDate() - row.daysAgo)
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const bookId = books.find((b) => b.title === row.title)!.id
      tx.objectStore('reading').put({ id: `${day}|${bookId}`, day, bookId, ms: row.min * 60_000, pages: row.pages, sessions: 1 })
    }
    await new Promise((r) => (tx.oncomplete = r))
    db.close()
  }, rows)
}

test('reading a book counts time and pages, and they show in Reading stats', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.getByRole('button', { name: 'Pride and Prejudice' }).first().tap()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
  const pageNum = async () => Number((await page.getByTestId('page-of').textContent())!.split(' of ')[0])
  const first = await pageNum()
  // Read for a while: a page turn every minute or so, until three new pages.
  for (let i = 0; i < 12 && (await pageNum()) < first + 3; i++) {
    await page.clock.fastForward(60_000)
    await tapPage(page, 0.85)
    await page.waitForTimeout(300)
  }
  const reached = await pageNum()
  expect(reached).toBeGreaterThanOrEqual(first + 3)
  await page.getByRole('button', { name: 'Back' }).tap()

  await openStats(page)
  const minutes = Number((await page.getByTestId('stats-total').textContent())!.replace(' min', ''))
  expect(minutes).toBeGreaterThanOrEqual(3)
  await expect(page.getByTestId('stats-pages')).toHaveText(String(reached - first))
  await expect(page.getByTestId('stats-average')).toHaveText(`${minutes} min`)
  await expect(page.getByTestId('stats-streak')).toHaveText('1 day')
  await expect(page.getByTestId('stats-book')).toHaveCount(1)
  await expect(page.getByTestId('stats-book')).toContainText('Pride and Prejudice')
  await expect(page.getByTestId('stats-book')).toContainText(`${minutes} min`)
})

test('week, month and year views add up past reading; streak counts days in a row', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Pride and Prejudice' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'The Tell-Tale Heart' })).toBeVisible()
  await seed(page, [
    { daysAgo: 0, title: 'Pride and Prejudice', min: 40, pages: 20 },
    { daysAgo: 1, title: 'The Tell-Tale Heart', min: 22, pages: 9 },
    { daysAgo: 2, title: 'Pride and Prejudice', min: 90, pages: 41 },
    { daysAgo: 400, title: 'Pride and Prejudice', min: 300, pages: 100 },
  ])
  await openStats(page)

  // The week view always includes today; yesterday and the day before may fall in last week.
  await expect(page.getByTestId('stats-bar')).toHaveCount(7)
  await expect(page.getByTestId('stats-streak')).toHaveText('3 days')
  await expect(page.locator('.bar.current')).toHaveCount(1)

  await page.getByRole('radio', { name: 'Year' }).tap()
  await expect(page.getByTestId('stats-bar')).toHaveCount(12)
  await expect(page.getByRole('heading', { name: 'THIS YEAR BY BOOK' })).toBeVisible()
  // The reading from over a year ago isn't in this year.
  const yearTotal = await page.getByTestId('stats-total').textContent()
  expect(['2 h 32 m', '2 h 10 m', '1 h 30 m', '40 min']).toContain(yearTotal)

  await page.getByRole('radio', { name: 'Month' }).tap()
  const days = await page.getByTestId('stats-bar').count()
  expect(days).toBeGreaterThanOrEqual(28)
  expect(days).toBeLessThanOrEqual(31)
  await expect(page.getByRole('heading', { name: 'THIS MONTH BY BOOK' })).toBeVisible()
  // Books are listed longest first.
  const rows = page.getByTestId('stats-book')
  await expect(rows.first()).toContainText('Pride and Prejudice')
})

test('with nothing read yet the screen says where the numbers will come from', async ({ page }) => {
  await page.goto('/')
  await openStats(page)
  await expect(page.getByTestId('stats-total')).toHaveText('0 min')
  await expect(page.getByTestId('stats-streak')).toHaveText('0 days')
  await expect(page.getByText('Time spent reading shows up here. It stays on your phone.')).toBeVisible()
})
