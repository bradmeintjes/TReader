// Touch input for the reader tests: real touch events, the way a finger uses the app.
// Mouse clicks fire no touch events, which is how a tap bug once slipped past the tests.
import type { Page } from '@playwright/test'

/** Tap the reader at a fraction of its width (0 = left edge, 1 = right edge). */
export async function tapPage(page: Page, xFraction: number) {
  const box = (await page.getByTestId('reader').boundingBox())!
  await page.touchscreen.tap(box.x + box.width * xFraction, box.y + box.height / 2)
}

/** A finger drag from one point to another, in small steps. */
export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, steps = 8) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await send('touchStart', from.x, from.y)
  for (let i = 1; i <= steps; i++) {
    await send('touchMove', from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps)
    await page.waitForTimeout(16)
  }
  await send('touchEnd', to.x, to.y)
  await cdp.detach()
}
