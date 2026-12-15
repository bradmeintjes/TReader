// Sorting, series and hiding finished books, driven by touch the way they're used on a phone.
import { settingSaved } from './settings.ts'
import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { longPress } from './touch.ts'

const fixture = (name: string) => path.join(import.meta.dirname, 'fixtures', name)
const grid = (page: Page) => page.locator('.grid')
const cards = (page: Page) => grid(page).locator(':scope > button')
const names = (page: Page) => cards(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(cards(page)).toHaveCount(2, { timeout: 15_000 })
})

async function addHolmes(page: Page) {
  await page.getByRole('button', { name: 'Add book' }).tap()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Choose files/ }).tap()
  await (await chooser).setFiles(['holmes-3.epub', 'holmes-1.epub', 'holmes-2.epub'].map(fixture))
  await expect(page.getByRole('status')).toContainText('Added 3 books.')
}

async function sortSheet(page: Page) {
  await page.getByRole('button', { name: /^Sort:/ }).tap()
  return page.getByRole('dialog', { name: 'Sort by' })
}

test('Sort changes the order, shows on the button and survives a reload', async ({ page }) => {
  // Neither demo book has been opened, so "Recent" puts the newest addition first.
  await expect(page.getByRole('button', { name: 'Sort: Recent' })).toBeVisible()
  expect(await names(page)).toEqual(['The Tell-Tale Heart', 'Pride and Prejudice'])

  let sheet = await sortSheet(page)
  await expect(sheet.getByRole('radio', { name: 'Recently read' })).toHaveAttribute('aria-checked', 'true')
  await sheet.getByRole('radio', { name: 'Title' }).tap()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('button', { name: 'Sort: Title' })).toBeVisible()
  expect(await names(page)).toEqual(['Pride and Prejudice', 'The Tell-Tale Heart'])

  sheet = await sortSheet(page)
  await sheet.getByRole('radio', { name: 'Recently added' }).tap()
  expect(await names(page)).toEqual(['The Tell-Tale Heart', 'Pride and Prejudice'])
  sheet = await sortSheet(page)
  await sheet.getByRole('radio', { name: 'Author' }).tap()
  expect(await names(page)).toEqual(['Pride and Prejudice', 'The Tell-Tale Heart'])

  await settingSaved(page, 'library.shelf', { sort: 'author' })
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sort: Author' })).toBeVisible()
  expect(await names(page)).toEqual(['Pride and Prejudice', 'The Tell-Tale Heart'])
})

test('a series stacks as one cover and opens to its books in order', async ({ page }) => {
  await addHolmes(page)
  const stack = page.getByRole('button', { name: 'Sherlock Holmes, series of 3' })
  await expect(stack).toBeVisible()
  await expect(stack).toContainText('Series · 3')
  await expect(cards(page)).toHaveCount(3)

  await stack.tap()
  await expect(page.getByRole('heading', { name: 'Sherlock Holmes' })).toBeVisible()
  await expect(page.getByText('Arthur Conan Doyle · 3 books')).toBeVisible()
  const rows = page.getByTestId('series-book')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0)).toHaveAccessibleName('A Study in Scarlet, Not started')
  await expect(rows.nth(0)).toContainText('Book 1')
  await expect(rows.nth(1)).toHaveAccessibleName('The Sign of the Four, Not started')
  await expect(rows.nth(1)).toContainText('Book 2')
  await expect(rows.nth(2)).toHaveAccessibleName('The Adventures of Sherlock Holmes, Not started')
  await expect(rows.nth(2)).toContainText('Book 3')
  const next = page.getByTestId('up-next')
  await expect(next).toContainText('A Study in Scarlet')

  // Finish book 1 from its long-press menu: the series moves on to book 2.
  await longPress(page, rows.nth(0))
  const menu = page.getByRole('dialog', { name: 'Book options' })
  await menu.getByRole('button', { name: 'Mark as finished' }).tap()
  await expect(rows.nth(0)).toHaveAccessibleName('A Study in Scarlet, Finished')
  await expect(page.getByText('Arthur Conan Doyle · 3 books · 1 finished')).toBeVisible()
  await expect(next).toContainText('The Sign of the Four')

  await next.getByRole('button', { name: 'Start' }).tap()
  await expect(page.getByTestId('reader')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'Sherlock Holmes' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to library' }).tap()
  await expect(stack).toBeVisible()
  // The book that Start opened is now the one to continue.
  await expect(page.getByText('CONTINUE READING')).toBeVisible()
  await expect(page.locator('.hero')).toContainText('The Sign of the Four')
})

test('Group series off shows every book; search finds books inside a series', async ({ page }) => {
  await addHolmes(page)
  await page.getByPlaceholder('Search').fill('sign of')
  await expect(cards(page)).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'The Sign of the Four' })).toBeVisible()
  await page.getByPlaceholder('Search').fill('holmes')
  await expect(cards(page)).toHaveCount(3)
  await page.getByPlaceholder('Search').fill('')

  const sheet = await sortSheet(page)
  const group = sheet.getByRole('switch', { name: 'Group series' })
  await expect(group).toHaveAttribute('aria-checked', 'true')
  await group.tap()
  await expect(group).toHaveAttribute('aria-checked', 'false')
  await page.keyboard.press('Escape')
  await expect(cards(page)).toHaveCount(5)
  await expect(page.getByTestId('series-card')).toHaveCount(0)
  await settingSaved(page, 'library.shelf', { groupSeries: false })
  await page.reload()
  await expect(cards(page)).toHaveCount(5)
})

test('Hide finished moves finished books under a Finished filter', async ({ page }) => {
  await longPress(page, page.getByRole('button', { name: 'Pride and Prejudice' }))
  await page.getByRole('dialog', { name: 'Book options' }).getByRole('button', { name: 'Mark as finished' }).tap()

  const sheet = await sortSheet(page)
  await sheet.getByRole('switch', { name: 'Hide finished' }).tap()
  await page.keyboard.press('Escape')
  await expect(cards(page)).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Pride and Prejudice' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Finished', exact: true }).tap()
  await expect(cards(page)).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Pride and Prejudice' })).toBeVisible()
  await page.getByRole('button', { name: 'All', exact: true }).tap()
  await expect(page.getByRole('button', { name: 'The Tell-Tale Heart' })).toBeVisible()

  // Turning it off brings the book back and drops the filter.
  const again = await sortSheet(page)
  await again.getByRole('switch', { name: 'Hide finished' }).tap()
  await page.keyboard.press('Escape')
  await expect(cards(page)).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Finished', exact: true })).toHaveCount(0)
})
