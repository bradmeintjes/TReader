import { expect, test, type Page } from '@playwright/test'
import { drag, tapPage } from './touch.ts'

const pageOf = (page: Page) => page.getByTestId('page-of')
const pageNum = async (page: Page) => Number((await pageOf(page).textContent())!.split(' of ')[0])

async function openBook(page: Page, title: string) {
  await page.goto('/')
  await page.getByRole('button', { name: title }).first().tap()
  await expect(page.getByTestId('reader')).toBeVisible()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
}

/** Turn pages until the footer page number moves past `from`. */
async function turnUntilPast(page: Page, from: number, how: () => Promise<void>) {
  for (let i = 0; i < 12; i++) {
    await how()
    await page.waitForTimeout(250)
    if ((await pageNum(page)) > from) return
  }
  throw new Error('page did not advance')
}

test('EPUB opens at the text, turns pages, and reopens at the same place', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  await expect(pageOf(page)).toHaveText(/^\d+ of \d{3}$/)
  const start = await pageNum(page)
  await turnUntilPast(page, start, () => tapPage(page, 0.8))
  const later = await pageNum(page)

  await page.getByRole('button', { name: 'Back' }).tap()
  // The continue-reading card now shows this book.
  await expect(page.getByText('CONTINUE READING')).toBeVisible()
  await page.getByText('CONTINUE READING').tap()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
  await expect(pageOf(page)).toHaveText(new RegExp(`^${later} of`))
})

/** The renderer's scroll offset, in pixels; one screen page is the reader width. */
const offset = (page: Page) =>
  page.evaluate(() => Math.round((document.querySelector('foliate-view') as any).renderer.start as number))

async function settle(page: Page) {
  let last = -1
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(150)
    const now = await offset(page)
    if (now === last) return now
    last = now
  }
  return last
}

test('each tap turns exactly one page and stays there', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  let at = await settle(page)
  const seen = [at]
  for (let i = 0; i < 3; i++) {
    await tapPage(page, 0.8)
    const next = await settle(page)
    expect(next).toBeGreaterThan(at)
    seen.push(next)
    at = next
  }
  // Even steps: one screen page per tap, never a bounce back.
  const steps = seen.slice(1).map((v, i) => v - seen[i])
  for (const s of steps) expect(Math.abs(s - steps[0])).toBeLessThan(4)

  await tapPage(page, 0.1)
  expect(await settle(page)).toBe(seen[2])
})

test('a swipe inside the text turns the page, both ways', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  const box = (await page.getByTestId('reader').boundingBox())!
  const y = box.y + box.height / 2
  const before = await settle(page)
  await drag(page, { x: box.width * 0.85, y }, { x: box.width * 0.2, y })
  const after = await settle(page)
  expect(after).toBeGreaterThan(before)
  await drag(page, { x: box.width * 0.2, y }, { x: box.width * 0.85, y })
  expect(await settle(page)).toBe(before)
})

test('turning across a chapter edge never shows a blank page, both ways', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  const state = () =>
    page.evaluate(() => {
      const v = document.querySelector('foliate-view') as any
      const r = v.renderer
      return { index: r.getContents()[0].index as number, page: r.page as number, pages: r.pages as number }
    })
  // Start of a chapter in the middle of the book.
  await page.evaluate(() => (document.querySelector('foliate-view') as any).renderer.goTo({ index: 12, anchor: 0 }))
  await settle(page)
  const start = await state()
  expect(start.page).toBe(1)

  // Record every frame: whether the view is visible and which page it shows.
  const record = () =>
    page.evaluate(() => {
      const v = document.querySelector('foliate-view') as any
      ;(window as any).frames_ = []
      const t0 = performance.now()
      const tick = () => {
        const r = v.renderer
        ;(window as any).frames_.push({ o: Number(getComputedStyle(v).opacity), page: r.page, pages: r.pages })
        if (performance.now() - t0 < 1200) requestAnimationFrame(tick)
      }
      tick()
    })
  const blankVisible = () =>
    page.evaluate(() =>
      ((window as any).frames_ as { o: number; page: number; pages: number }[]).filter(
        (f) => f.o > 0.05 && (f.page < 1 || f.page > f.pages - 2),
      ).length,
    )

  await record()
  await tapPage(page, 0.1)
  await page.waitForTimeout(1300)
  const back = await state()
  expect(back.index).toBeLessThan(start.index)
  expect(back.page).toBe(back.pages - 2)
  expect(await blankVisible()).toBe(0)

  await record()
  await tapPage(page, 0.8)
  await page.waitForTimeout(1300)
  const forward = await state()
  expect(forward.index).toBe(start.index)
  expect(forward.page).toBe(1)
  expect(await blankVisible()).toBe(0)
})

test('tracker: Contents jumps to a chapter, outside tap closes it', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  await page.getByRole('button', { name: 'Show page tracker' }).tap()
  const tracker = page.getByRole('dialog', { name: 'Page tracker' })
  await expect(tracker).toBeVisible()
  await expect(tracker.getByText(/pages? left in chapter|Last page in chapter/)).toBeVisible()
  await tracker.getByRole('button', { name: 'Contents' }).tap()
  const row = tracker.getByRole('button', { name: /^V\s+\d+$/ })
  const startPage = Number((await row.locator('span').last().textContent())!)
  await row.tap()
  await expect(tracker).toBeHidden()
  await expect(pageOf(page)).toHaveText(new RegExp(`^${startPage} of`))

  await page.getByRole('button', { name: 'Show page tracker' }).tap()
  await page.getByRole('button', { name: 'Close page tracker' }).tap({ position: { x: 20, y: 120 } })
  await expect(tracker).toBeHidden()
})

test('bookmarks: add from the top bar, list in the tracker, remove', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  const mark = page.getByRole('button', { name: 'Bookmark this page' })
  await mark.tap()
  await expect(mark).toHaveAttribute('aria-pressed', 'true')
  const n = await pageNum(page)

  await page.getByRole('button', { name: 'Show page tracker' }).tap()
  const tracker = page.getByRole('dialog', { name: 'Page tracker' })
  await tracker.getByRole('button', { name: 'Bookmarks' }).tap()
  await expect(tracker.getByText(`page ${n}`)).toBeVisible()
  await expect(tracker.getByText('Today')).toBeVisible()
  await tracker.getByRole('button', { name: 'Remove bookmark' }).tap()
  await expect(tracker.getByText(`page ${n}`)).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(mark).toHaveAttribute('aria-pressed', 'false')
})

test('PDF uses its real pages', async ({ page }) => {
  await openBook(page, 'The Tell-Tale Heart')
  await expect(pageOf(page)).toHaveText('1 of 10')
  await tapPage(page, 0.8)
  await expect(pageOf(page)).toHaveText('2 of 10')
  await tapPage(page, 0.1)
  await expect(pageOf(page)).toHaveText('1 of 10')
  await page.getByRole('button', { name: 'Show page tracker' }).tap()
  // Drag the slider with a finger to about two thirds along.
  const slider = (await page.getByLabel('Drag to change page').boundingBox())!
  const y = slider.y + slider.height / 2
  await drag(page, { x: slider.x + 4, y }, { x: slider.x + slider.width * 0.67, y })
  await expect(pageOf(page)).toHaveText(/^[67] of 10$/)
})

test('Android Back leaves the reader', async ({ page }) => {
  await openBook(page, 'The Tell-Tale Heart')
  await page.keyboard.press('Escape')
  await expect(page.getByPlaceholder('Search')).toBeVisible()
})

test('FB2 and CBZ open too', async ({ page }) => {
  await page.goto('/')
  const dir = new URL('./fixtures/', import.meta.url).pathname
  await page.getByRole('button', { name: 'Add book' }).tap()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Choose files/ }).tap()
  await (await chooser).setFiles([dir + 'tiny-tale.fb2', dir + 'tiny-comic.cbz'])
  await expect(page.getByRole('status')).toContainText('Added 2 books.')

  await page.getByRole('button', { name: 'A Tiny Tale' }).tap()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
  await expect(pageOf(page)).toHaveText(/^1 of \d+$/)
  await page.getByRole('button', { name: 'Show page tracker' }).tap()
  await page.getByRole('button', { name: 'Contents' }).tap()
  await expect(page.getByRole('button', { name: /Chapter Two/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'tiny-comic' }).tap()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
  await expect(pageOf(page)).toHaveText('1 of 3')
  await tapPage(page, 0.8)
  await expect(pageOf(page)).toHaveText('2 of 3')
})

test('a swipe turns PDF pages, both ways', async ({ page }) => {
  await openBook(page, 'The Tell-Tale Heart')
  await expect(pageOf(page)).toHaveText('1 of 10')
  const box = (await page.getByTestId('reader').boundingBox())!
  const y = box.y + box.height / 2
  await drag(page, { x: box.width * 0.85, y }, { x: box.width * 0.2, y })
  await expect(pageOf(page)).toHaveText('2 of 10')
  await drag(page, { x: box.width * 0.2, y }, { x: box.width * 0.85, y })
  await expect(pageOf(page)).toHaveText('1 of 10')
})

test('a link in a book asks before opening', async ({ page }) => {
  await page.addInitScript(() => {
    ;(window as any).opened = []
    window.open = ((url: string) => {
      ;(window as any).opened.push(url)
      return null
    }) as typeof window.open
  })
  await openBook(page, 'Pride and Prejudice')
  // The imprint page links to Standard Ebooks.
  const imprint = await page.evaluate(() => {
    const v = document.querySelector('foliate-view') as any
    return v.book.sections.findIndex((s: any) => String(s.id).includes('imprint'))
  })
  await page.evaluate((i) => (document.querySelector('foliate-view') as any).renderer.goTo({ index: i, anchor: 0 }), imprint)
  await settle(page)
  // The book's frame sits in a closed shadow root, so find the link's spot on screen and
  // tap there with a finger.
  const tapLink = async () => {
    const at = await page.evaluate(() => {
      const r = (document.querySelector('foliate-view') as any).renderer
      const doc: Document = r.getContents()[0].doc
      const a = doc.querySelector('a[href^="https://"]')!
      const box = a.getBoundingClientRect()
      const frame = doc.defaultView!.frameElement!.getBoundingClientRect()
      return { x: frame.left + box.left + box.width / 2, y: frame.top + box.top + box.height / 2 }
    })
    await page.touchscreen.tap(at.x, at.y)
  }
  await tapLink()
  const prompt = page.getByRole('dialog', { name: 'Open link?' })
  await expect(prompt).toContainText('https://')
  await prompt.getByRole('button', { name: 'Cancel' }).tap()
  await expect(prompt).toBeHidden()
  expect(await page.evaluate(() => (window as any).opened)).toEqual([])

  await tapLink()
  await prompt.getByRole('button', { name: 'Open' }).tap()
  const opened: string[] = await page.evaluate(() => (window as any).opened)
  expect(opened).toHaveLength(1)
  expect(opened[0]).toMatch(/^https:\/\//)
})
