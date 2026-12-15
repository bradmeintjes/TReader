// Editing a book's details from its long-press menu, by touch.
import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { longPress } from './touch.ts'

const fixture = (name: string) => path.join(import.meta.dirname, 'fixtures', name)
const grid = (page: Page) => page.locator('.grid')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(grid(page).locator(':scope > button')).toHaveCount(2, { timeout: 15_000 })
})

async function openEditor(page: Page, title: string) {
  await longPress(page, grid(page).getByRole('button', { name: title }))
  await page.getByRole('dialog', { name: 'Book options' }).getByRole('button', { name: 'Edit details' }).tap()
  await expect(page.getByRole('heading', { name: 'Edit details' })).toBeVisible()
}

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true })

test('edits title, author, series and summary, and they show everywhere', async ({ page }) => {
  await openEditor(page, 'Pride and Prejudice')
  await expect(field(page, 'Title')).toHaveValue('Pride and Prejudice')
  await expect(field(page, 'Author')).toHaveValue('Jane Austen')
  await expect(field(page, 'Summary')).toHaveValue(/most enduring novels/)

  await field(page, 'Title').tap()
  await field(page, 'Title').fill('Pride & Prejudice')
  await field(page, 'Author').fill('J. Austen')
  await field(page, 'Series').fill('Austen Novels')
  await field(page, 'Number').fill('2')
  await field(page, 'Summary').fill('Five sisters and one proud man.')
  await page.getByRole('button', { name: 'Save' }).tap()

  await expect(page.getByRole('status')).toHaveText('Details saved.')
  const card = grid(page).getByRole('button', { name: 'Pride & Prejudice' })
  await expect(card).toBeVisible()
  await longPress(page, card)
  const menu = page.getByRole('dialog', { name: 'Book options' })
  await expect(menu.getByText('J. Austen · EPUB')).toBeVisible()
  await expect(menu.getByTestId('book-summary')).toHaveText('Five sisters and one proud man.')

  // Still there after a restart.
  await page.reload()
  await expect(grid(page).getByRole('button', { name: 'Pride & Prejudice' })).toBeVisible()
  await page.getByPlaceholder('Search').fill('austen novels')
  await expect(grid(page).getByRole('button', { name: 'Pride & Prejudice' })).toBeVisible()
})

test('Save needs a title and a number; Back throws the changes away', async ({ page }) => {
  await openEditor(page, 'Pride and Prejudice')
  const save = page.getByRole('button', { name: 'Save' })
  await field(page, 'Title').fill('')
  await expect(save).toBeDisabled()
  await field(page, 'Title').fill('Something else')
  await field(page, 'Number').fill('two')
  await expect(save).toBeDisabled()
  await field(page, 'Number').fill('')
  await expect(save).toBeEnabled()

  await page.getByRole('button', { name: 'Back to library' }).tap()
  await expect(grid(page).getByRole('button', { name: 'Pride and Prejudice' })).toBeVisible()
  await expect(grid(page).getByRole('button', { name: 'Something else' })).toHaveCount(0)
})

test("Reset brings back the file's own details", async ({ page }) => {
  await openEditor(page, 'Pride and Prejudice')
  await field(page, 'Title').fill('My copy')
  await field(page, 'Author').fill('')
  await field(page, 'Summary').fill('')
  await page.getByRole('button', { name: 'Save' }).tap()
  await expect(grid(page).getByRole('button', { name: 'My copy' })).toBeVisible()

  await openEditor(page, 'My copy')
  await page.getByRole('button', { name: "Reset to the file's details" }).tap()
  await expect(field(page, 'Title')).toHaveValue('Pride and Prejudice')
  await expect(field(page, 'Author')).toHaveValue('Jane Austen')
  await expect(field(page, 'Summary')).toHaveValue(/most enduring novels/)
  await expect(page.getByTestId('cover-caption')).toHaveText('Cover from the book')
  await page.getByRole('button', { name: 'Save' }).tap()
  await expect(grid(page).getByRole('button', { name: 'Pride and Prejudice' })).toBeVisible()
})

test('a book without a cover gets a chosen image, or its first page', async ({ page }) => {
  await page.getByRole('button', { name: 'Add book' }).tap()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Choose files/ }).tap()
  await (await chooser).setFiles(fixture('tiny-tale.fb2'))
  const tale = grid(page).getByRole('button', { name: 'A Tiny Tale' })
  await expect(tale).toBeVisible()
  await expect(tale.locator('img')).toHaveCount(0)

  await openEditor(page, 'A Tiny Tale')
  await expect(page.getByTestId('cover-caption')).toHaveText('Generated cover')
  const pick = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose an image' }).tap()
  await (await pick).setFiles(fixture('red-cover.png'))
  await expect(page.getByTestId('cover-caption')).toHaveText('Your image')
  await expect(page.getByTestId('edit-cover').locator('img')).toBeVisible()
  await page.getByRole('button', { name: 'Save' }).tap()
  await expect(tale.locator('img')).toBeVisible()

  // The PDF's first page can stand in as its cover again after a custom one.
  await openEditor(page, 'The Tell-Tale Heart')
  await expect(page.getByTestId('cover-caption')).toHaveText('Cover from the book')
  const pick2 = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose an image' }).tap()
  await (await pick2).setFiles(fixture('red-cover.png'))
  await expect(page.getByTestId('cover-caption')).toHaveText('Your image')
  await page.getByRole('button', { name: 'Use a page from the book' }).tap()
  await expect(page.getByTestId('cover-caption')).toHaveText('Cover from the book')
  await expect(page.getByTestId('edit-cover').locator('img')).toBeVisible()
})
