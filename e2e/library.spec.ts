import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { longPress } from './touch.ts'

const fixture = (name: string) => path.join(import.meta.dirname, 'fixtures', name)
const grid = (page: Page) => page.locator('.grid')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  // First launch adds the two demo books.
  await expect(grid(page).getByRole('button')).toHaveCount(2, { timeout: 15_000 })
})

test('demo books arrive on first launch with covers from the files', async ({ page }) => {
  const pride = page.getByRole('button', { name: 'Pride and Prejudice' })
  const poe = page.getByRole('button', { name: 'The Tell-Tale Heart' })
  await expect(pride).toBeVisible()
  await expect(poe).toBeVisible()
  await expect(pride.locator('img')).toBeVisible()
  await expect(poe.locator('img')).toBeVisible()
  // Not added twice after a reload.
  await page.reload()
  await expect(grid(page).getByRole('button')).toHaveCount(2)
})

test('format filters and search narrow the grid', async ({ page }) => {
  await page.getByRole('button', { name: 'PDF', exact: true }).click()
  await expect(grid(page).getByRole('button')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'The Tell-Tale Heart' })).toBeVisible()
  await page.getByRole('button', { name: 'All', exact: true }).click()
  await page.getByPlaceholder('Search').fill('austen')
  await expect(grid(page).getByRole('button')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Pride and Prejudice' })).toBeVisible()
  await page.getByPlaceholder('Search').fill('zzz')
  await expect(page.getByText('No matching books.')).toBeVisible()
})

test('long press opens the book menu, and Back closes it', async ({ page }) => {
  await page.getByRole('button', { name: 'Pride and Prejudice' }).click({ button: 'right' })
  const menu = page.getByRole('dialog', { name: 'Book options' })
  await expect(menu).toBeVisible()
  await expect(menu.getByText('Jane Austen · EPUB')).toBeVisible()
  await menu.getByRole('button', { name: 'Book details' }).click()
  await expect(menu.getByText('Added')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(page.getByPlaceholder('Search')).toBeVisible()
})

test('mark as finished fills the progress bar', async ({ page }) => {
  const pride = page.getByRole('button', { name: 'Pride and Prejudice' })
  await pride.click({ button: 'right' })
  await page.getByRole('button', { name: 'Mark as finished' }).click()
  await expect(pride.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
})

test('remove a book, then add the demo books back from Settings', async ({ page }) => {
  await page.getByRole('button', { name: 'The Tell-Tale Heart' }).click({ button: 'right' })
  await page.getByRole('button', { name: 'Remove from library' }).click()
  await expect(grid(page).getByRole('button')).toHaveCount(1)
  // A single format left, so no filter chips.
  await expect(page.getByRole('button', { name: 'PDF', exact: true })).toBeHidden()

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: /Demo books/ }).click()
  await expect(page.getByText('Demo books are in your library.')).toBeVisible()
  await page.getByRole('button', { name: 'Back to library' }).click()
  await expect(grid(page).getByRole('button')).toHaveCount(2)
})

async function choose(page: Page, files: string[]) {
  await page.getByRole('button', { name: 'Add book' }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Choose files/ }).click()
  await (await chooser).setFiles(files)
}

test('import a book file and reject an unsupported one', async ({ page }) => {
  await choose(page, [fixture('tiny-tale.fb2'), fixture('notes.txt')])
  await expect(page.getByRole('status')).toContainText('Added 1 book.')
  await expect(page.getByRole('status')).toContainText("Can't open notes.txt.")
  const tale = page.getByRole('button', { name: 'A Tiny Tale' })
  await expect(tale).toBeVisible()
  await expect(page.getByRole('button', { name: 'FB2', exact: true })).toBeVisible()

  await choose(page, [fixture('tiny-tale.fb2')])
  await expect(page.getByRole('status')).toContainText('Already in your library.')
  await expect(grid(page).getByRole('button')).toHaveCount(3)
})

test('the book menu shows the summary, and says when a book has none', async ({ page }) => {
  await page.getByRole('button', { name: 'Pride and Prejudice' }).click({ button: 'right' })
  const menu = page.getByRole('dialog', { name: 'Book options' })
  const summary = menu.getByTestId('book-summary')
  await expect(summary).toContainText('Pride and Prejudice may today be one of Jane Austen')
  await expect(summary).toHaveAttribute('aria-expanded', 'false')
  const short = (await summary.boundingBox())!.height
  await summary.tap()
  await expect(summary).toHaveAttribute('aria-expanded', 'true')
  expect((await summary.boundingBox())!.height).toBeGreaterThan(short)
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'The Tell-Tale Heart' }).click({ button: 'right' })
  await expect(menu.getByTestId('book-summary')).toHaveCount(0)
  await menu.getByRole('button', { name: 'Book details' }).tap()
  await expect(menu.getByText('Not included in this book')).toBeVisible()
})

test('a touch long press opens the book menu, which stays open until a tap outside it', async ({ page }) => {
  await longPress(page, page.getByRole('button', { name: 'Pride and Prejudice' }))
  const menu = page.getByRole('dialog', { name: 'Book options' })
  await expect(menu).toBeVisible()
  await page.waitForTimeout(400)
  await expect(menu).toBeVisible()
  await page.touchscreen.tap(200, 120)
  await expect(menu).toBeHidden()
})
