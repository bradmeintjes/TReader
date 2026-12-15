import { expect, test, type Page } from '@playwright/test'
import { settingSaved } from './settings.ts'

const pageOf = (page: Page) => page.getByTestId('page-of')
const totalPages = async (page: Page) => Number((await pageOf(page).textContent())!.split(' of ')[1])

async function openBook(page: Page, title: string) {
  await page.goto('/')
  await page.getByRole('button', { name: title }).first().tap()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
}

test('theme tiles recolour the page and persist', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openBook(page, 'Pride and Prejudice')
  const reader = page.getByTestId('reader')
  await expect(reader).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await page.getByRole('button', { name: 'Themes and settings' }).tap()
  const sheet = page.getByRole('dialog', { name: 'Themes and settings' })
  await sheet.getByRole('button', { name: /Paper/ }).tap()
  await expect(reader).toHaveCSS('background-color', 'rgb(237, 235, 230)')
  await expect(sheet.getByRole('button', { name: /Paper/ })).toHaveAttribute('aria-pressed', 'true')

  await settingSaved(page, 'reading', { theme: 'paper' })
  await page.reload()
  await page.getByRole('button', { name: 'Pride and Prejudice' }).first().tap()
  await expect(page.getByTestId('reader')).toHaveCSS('background-color', 'rgb(237, 235, 230)')
})

test('in dark mode each theme has its own dark colours', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await openBook(page, 'Pride and Prejudice')
  const reader = page.getByTestId('reader')
  await page.getByRole('button', { name: 'Themes and settings' }).tap()
  const sheet = page.getByRole('dialog', { name: 'Themes and settings' })
  const seen = new Set<string>()
  for (const name of ['Classic', 'Quiet', 'Paper', 'Calm', 'Focus']) {
    await sheet.getByRole('button', { name: new RegExp(name) }).tap()
    await expect(sheet.getByRole('button', { name: new RegExp(name) })).toHaveAttribute('aria-pressed', 'true')
    seen.add(await reader.evaluate((el) => getComputedStyle(el).backgroundColor))
  }
  expect(seen.size).toBe(5)
  // Calm stays warm at night.
  await sheet.getByRole('button', { name: /Calm/ }).tap()
  await expect(reader).toHaveCSS('background-color', 'rgb(58, 49, 38)')
})

test('text size does not change the fixed page numbers', async ({ page }) => {
  // Page numbers are fixed-size, so changing the text size must not change the total.
  await openBook(page, 'Pride and Prejudice')
  const before = await totalPages(page)
  await page.getByRole('button', { name: 'Themes and settings' }).tap()
  await page.getByRole('button', { name: 'Larger text' }).tap()
  await page.getByRole('button', { name: 'Larger text' }).tap()
  await page.waitForTimeout(500)
  expect(await totalPages(page)).toBe(before)
})

test('Customize options and reset', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  await page.getByRole('button', { name: 'Themes and settings' }).tap()
  await page.getByRole('button', { name: 'Customize' }).tap()
  const bold = page.getByRole('switch', { name: 'Bold text' })
  await bold.tap()
  await expect(bold).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'More line spacing' }).tap()
  await expect(page.getByText('Relaxed')).toBeVisible()
  await page.getByRole('button', { name: 'Toggle pages or scrolling' }).tap()
  await expect(page.getByRole('button', { name: 'Toggle pages or scrolling' })).toHaveText('Scroll')
  await page.getByRole('button', { name: 'Reset to defaults' }).tap()
  await expect(bold).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByText('Normal', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Toggle pages or scrolling' })).toHaveText('Pages')
})

test('brightness dims the page in the browser build', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  await page.getByRole('button', { name: 'Themes and settings' }).tap()
  await page.getByLabel('Brightness').fill('40')
  await expect(page.locator('.dim')).toHaveCSS('opacity', '0.45')
})

test('PDF gets fit options instead of text options', async ({ page }) => {
  await openBook(page, 'The Tell-Tale Heart')
  await expect(page.getByRole('button', { name: 'Search in book' })).toBeHidden()
  await page.getByRole('button', { name: 'Themes and settings' }).tap()
  const sheet = page.getByRole('dialog', { name: 'Themes and settings' })
  await expect(sheet.getByRole('button', { name: 'Larger text' })).toBeHidden()
  await sheet.getByRole('button', { name: 'Fit width' }).tap()
  await expect(sheet.getByRole('button', { name: 'Fit width' })).toHaveAttribute('aria-pressed', 'true')
  await sheet.getByRole('button', { name: 'Customize' }).tap()
  await expect(sheet.getByRole('switch', { name: 'Invert pages in dark mode' })).toBeVisible()
})

test('search finds text and jumps to it', async ({ page }) => {
  await openBook(page, 'Pride and Prejudice')
  await page.getByRole('button', { name: 'Search in book' }).tap()
  await page.getByPlaceholder('Search in book').fill('Lady Catherine de Bourgh')
  await page.keyboard.press('Enter')
  const hits = page.getByRole('dialog', { name: 'Search in book' }).getByRole('button').filter({ hasText: 'Lady Catherine' })
  await expect(hits.first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(/\d+\+? results/)).toBeVisible({ timeout: 30_000 })
  await hits.first().tap()
  await expect(page.getByRole('dialog', { name: 'Search in book' })).toBeHidden()
  const n = Number((await pageOf(page).textContent())!.split(' of ')[0])
  expect(n).toBeGreaterThan(50)
})
