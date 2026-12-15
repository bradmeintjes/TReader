import { settingSaved } from './settings.ts'
import { expect, test } from '@playwright/test'
import { drag } from './touch.ts'

test('opens to the library with its top row', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByPlaceholder('Search')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Downloads' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible()
})

test('navigates to Downloads and back', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Downloads' }).click()
  await expect(page.getByRole('heading', { name: 'Downloads' })).toBeVisible()
  await page.getByRole('button', { name: 'Back to library' }).click()
  await expect(page.getByPlaceholder('Search')).toBeVisible()
})

test('Back key returns from Settings', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByPlaceholder('Search')).toBeVisible()
})

test('dark mode switches from Settings and survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  const html = page.locator('html')
  const value = page.getByTestId('dark-mode-value')
  await expect(value).toHaveText('Auto')
  await expect(html).toHaveAttribute('data-theme', 'light')

  await page.getByRole('button', { name: /Dark mode/ }).click()
  await expect(value).toHaveText('On')
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(html).toHaveCSS('background-color', 'rgb(13, 21, 18)')

  await settingSaved(page, 'app.darkMode', 'on')
  await page.reload()
  await expect(html).toHaveAttribute('data-theme', 'dark')

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: /Dark mode/ }).click()
  await expect(value).toHaveText('Off')
  await expect(html).toHaveAttribute('data-theme', 'light')
})

test('Auto follows the device setting', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('colour theme changes from Settings and survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).tap()
  const accent = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--ui-accent'))
  await expect(page.getByTestId('palette-value')).toHaveText('Forest')
  expect(await accent()).toBe('#1F7A55')

  await page.getByRole('button', { name: /Colour theme/ }).tap()
  const sheet = page.getByRole('dialog', { name: 'Colour theme' })
  await expect(sheet.getByRole('button', { name: 'Forest' })).toHaveAttribute('aria-pressed', 'true')
  await sheet.getByRole('button', { name: 'Ink' }).tap()
  await expect(sheet).toBeHidden()
  await expect(page.getByTestId('palette-value')).toHaveText('Ink')
  expect(await accent()).toBe('#1E2A44')
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(244, 241, 234)')

  await settingSaved(page, 'app.palette', 'ink')
  await page.reload()
  expect(await accent()).toBe('#1E2A44')
  await page.getByRole('button', { name: 'Settings' }).tap()
  await expect(page.getByTestId('palette-value')).toHaveText('Ink')
})

test('search and buttons stay at the top while the library scrolls', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByPlaceholder('Search')).toBeVisible()
  // Make the shelf taller than the screen, then scroll to its end with a touch drag.
  await page.locator('.library').evaluate((el) => {
    const spacer = document.createElement('div')
    spacer.style.height = '3000px'
    spacer.style.flexShrink = '0'
    el.appendChild(spacer)
  })
  await drag(page, { x: 200, y: 700 }, { x: 200, y: 100 }, 10)
  await page.locator('.library').evaluate((el) => el.scrollTo(0, el.scrollHeight))
  await expect.poll(() => page.locator('.library').evaluate((el) => el.scrollTop)).toBeGreaterThan(1000)
  for (const target of [page.getByPlaceholder('Search'), page.getByRole('button', { name: 'Settings' })]) {
    const box = (await target.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeLessThan(80)
  }
  // The bar stays on top of the shelf and still takes taps.
  await page.getByRole('button', { name: 'Downloads' }).tap()
  await expect(page.getByRole('heading', { name: 'Downloads' })).toBeVisible()
})
