// Every sheet works the same way: a handle on top, drag it (or the sheet) down to close,
// or tap outside it. No sheet has its own close button.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { drag, longPress } from './touch.ts'

/** Put a finger on `from` and drag it down by `dy` pixels. */
async function dragDown(page: Page, from: Locator, dy: number, steps = 10) {
  // Let the sheet finish sliding in, so the finger lands where it aims.
  await page.waitForTimeout(250)
  const box = (await from.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await drag(page, { x, y }, { x, y: y + dy }, steps)
}

async function bookMenu(page: Page) {
  await page.goto('/')
  await longPress(page, page.getByRole('button', { name: 'Pride and Prejudice' }))
  const sheet = page.getByRole('dialog', { name: 'Book options' })
  await expect(sheet).toBeVisible()
  return sheet
}

async function openReader(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Pride and Prejudice' }).first().tap()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
}

test('the book menu closes when its handle is dragged down, and springs back from a short drag', async ({ page }) => {
  const sheet = await bookMenu(page)
  const handle = sheet.getByTestId('sheet-handle')
  await expect(handle).toBeVisible()

  await dragDown(page, handle, 40)
  await page.waitForTimeout(300)
  await expect(sheet).toBeVisible()
  // It went back to where it was.
  expect(await sheet.evaluate((el) => getComputedStyle(el).transform)).toBe('none')

  await dragDown(page, handle, 260)
  await expect(sheet).toBeHidden()
})

test('a quick flick down closes a sheet even when it is short', async ({ page }) => {
  const sheet = await bookMenu(page)
  await dragDown(page, sheet.getByTestId('sheet-handle'), 90, 2)
  await expect(sheet).toBeHidden()
})

test('dragging the sheet body down closes it, and the drag does not press what it started on', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^Sort:/ }).tap()
  const sheet = page.getByRole('dialog', { name: 'Sort by' })
  await expect(sheet).toBeVisible()

  // A short drag that starts on an option: nothing is chosen, the sheet stays.
  await dragDown(page, sheet.getByRole('radio', { name: 'Title' }), 40)
  await page.waitForTimeout(400)
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('radio', { name: 'Recently read' })).toHaveAttribute('aria-checked', 'true')

  await dragDown(page, sheet.getByRole('radio', { name: 'Title' }), 300)
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('button', { name: 'Sort: Recent' })).toBeVisible()
})

test('tapping outside a sheet closes it', async ({ page }) => {
  const sheet = await bookMenu(page)
  await page.touchscreen.tap(200, 60)
  await expect(sheet).toBeHidden()
})

test('reading settings: no X, the page stays visible behind, and it drags closed like the others', async ({ page }) => {
  await openReader(page)
  await page.getByRole('button', { name: 'Themes and settings' }).tap()
  const sheet = page.getByRole('dialog', { name: 'Themes and settings' })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Close' })).toHaveCount(0)
  // No dimming: the page behind is the live preview.
  const scrim = page.getByRole('button', { name: 'Close', exact: true })
  expect(await scrim.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)')

  // Sliding the brightness sideways doesn't close it.
  const bright = sheet.getByRole('slider', { name: 'Brightness' })
  const b = (await bright.boundingBox())!
  await drag(page, { x: b.x + b.width * 0.8, y: b.y + b.height / 2 }, { x: b.x + b.width * 0.3, y: b.y + b.height / 2 + 12 })
  await page.waitForTimeout(300)
  await expect(sheet).toBeVisible()

  await dragDown(page, sheet.getByTestId('sheet-handle'), 300)
  await expect(sheet).toBeHidden()

  // And tapping the page outside it closes it too, without turning the page.
  const before = await page.getByTestId('page-of').textContent()
  await page.getByRole('button', { name: 'Themes and settings' }).tap()
  await expect(sheet).toBeVisible()
  await page.touchscreen.tap(200, 200)
  await expect(sheet).toBeHidden()
  await expect(page.getByTestId('page-of')).toHaveText(before!)
})

test('every sheet has a handle and none has its own close button', async ({ page }) => {
  const check = async (sheet: Locator) => {
    await expect(sheet).toBeVisible()
    await expect(sheet.getByTestId('sheet-handle')).toBeVisible()
    await expect(sheet.getByRole('button', { name: /^close/i })).toHaveCount(0)
    await dragDown(page, sheet.getByTestId('sheet-handle'), 300)
    await expect(sheet).toBeHidden()
  }

  await check(await bookMenu(page))

  await page.getByRole('button', { name: 'Add book' }).tap()
  await check(page.getByRole('dialog', { name: 'Add books' }))

  await page.getByRole('button', { name: /^Sort:/ }).tap()
  await check(page.getByRole('dialog', { name: 'Sort by' }))

  await page.getByRole('button', { name: 'Settings' }).tap()
  await page.getByRole('button', { name: /Colour theme/ }).tap()
  await check(page.getByRole('dialog', { name: 'Colour theme' }))
  await page.getByRole('button', { name: 'Back to library' }).tap()

  await page.getByRole('button', { name: 'Pride and Prejudice' }).first().tap()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Themes and settings' }).tap()
  await check(page.getByRole('dialog', { name: 'Themes and settings' }))
})
