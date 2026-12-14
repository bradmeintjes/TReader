import { expect, test } from '@playwright/test'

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
