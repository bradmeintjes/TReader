import { expect, test, type Page } from '@playwright/test'

const pageOf = (page: Page) => page.getByTestId('page-of')
const pageNum = async (page: Page) => Number((await pageOf(page).textContent())!.split(' of ')[0])

async function openBook(page: Page, title: string) {
  await page.goto('/')
  await page.getByRole('button', { name: title }).first().click()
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
  await turnUntilPast(page, start, () => page.keyboard.press('ArrowRight'))
  const later = await pageNum(page)

  await page.getByRole('button', { name: 'Back' }).click()
  // The continue-reading card now shows this book.
  await expect(page.getByText('CONTINUE READING')).toBeVisible()
  await page.getByText('CONTINUE READING').click()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
  await expect(pageOf(page)).toHaveText(new RegExp(`^${later} of`))
})

test('tapping the right of the page goes forward, the left goes back', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  const box = (await page.getByTestId('reader').boundingBox())!
  const start = await pageNum(page)
  await turnUntilPast(page, start, () => page.mouse.click(box.width * 0.8, box.height / 2))
  const forward = await pageNum(page)
  for (let i = 0; i < 12 && (await pageNum(page)) >= forward; i++) {
    await page.mouse.click(box.width * 0.1, box.height / 2)
    await page.waitForTimeout(250)
  }
  expect(await pageNum(page)).toBeLessThan(forward)
})

test('tracker: Contents jumps to a chapter, outside tap closes it', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  await page.getByRole('button', { name: 'Show page tracker' }).click()
  const tracker = page.getByRole('dialog', { name: 'Page tracker' })
  await expect(tracker).toBeVisible()
  await expect(tracker.getByText(/pages? left in chapter|Last page in chapter/)).toBeVisible()
  await tracker.getByRole('button', { name: 'Contents' }).click()
  const row = tracker.getByRole('button', { name: /^V\s+\d+$/ })
  const startPage = Number((await row.locator('span').last().textContent())!)
  await row.click()
  await expect(tracker).toBeHidden()
  await expect(pageOf(page)).toHaveText(new RegExp(`^${startPage} of`))

  await page.getByRole('button', { name: 'Show page tracker' }).click()
  await page.getByRole('button', { name: 'Close page tracker' }).click({ position: { x: 20, y: 120 } })
  await expect(tracker).toBeHidden()
})

test('bookmarks: add from the top bar, list in the tracker, remove', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  const mark = page.getByRole('button', { name: 'Bookmark this page' })
  await mark.click()
  await expect(mark).toHaveAttribute('aria-pressed', 'true')
  const n = await pageNum(page)

  await page.getByRole('button', { name: 'Show page tracker' }).click()
  const tracker = page.getByRole('dialog', { name: 'Page tracker' })
  await tracker.getByRole('button', { name: 'Bookmarks' }).click()
  await expect(tracker.getByText(`page ${n}`)).toBeVisible()
  await expect(tracker.getByText('Today')).toBeVisible()
  await tracker.getByRole('button', { name: 'Remove bookmark' }).click()
  await expect(tracker.getByText(`page ${n}`)).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(mark).toHaveAttribute('aria-pressed', 'false')
})

test('PDF uses its real pages', async ({ page }) => {
  await openBook(page, 'The Tell-Tale Heart')
  await expect(pageOf(page)).toHaveText('1 of 10')
  await page.keyboard.press('ArrowRight')
  await expect(pageOf(page)).toHaveText('2 of 10')
  await page.getByRole('button', { name: 'Show page tracker' }).click()
  await page.getByLabel('Drag to change page').fill('7')
  await expect(pageOf(page)).toHaveText('7 of 10')
})

test('Android Back leaves the reader', async ({ page }) => {
  await openBook(page, 'The Tell-Tale Heart')
  await page.keyboard.press('Escape')
  await expect(page.getByPlaceholder('Search')).toBeVisible()
})

test('FB2 and CBZ open too', async ({ page }) => {
  await page.goto('/')
  const dir = new URL('./fixtures/', import.meta.url).pathname
  await page.getByRole('button', { name: 'Add book' }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Choose files/ }).click()
  await (await chooser).setFiles([dir + 'tiny-tale.fb2', dir + 'tiny-comic.cbz'])
  await expect(page.getByRole('status')).toContainText('Added 2 books.')

  await page.getByRole('button', { name: 'A Tiny Tale' }).click()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
  await expect(pageOf(page)).toHaveText(/^1 of \d+$/)
  await page.getByRole('button', { name: 'Show page tracker' }).click()
  await page.getByRole('button', { name: 'Contents' }).click()
  await expect(page.getByRole('button', { name: /Chapter Two/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'tiny-comic' }).click()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
  await expect(pageOf(page)).toHaveText('1 of 3')
  await page.keyboard.press('ArrowRight')
  await expect(pageOf(page)).toHaveText('2 of 3')
})
