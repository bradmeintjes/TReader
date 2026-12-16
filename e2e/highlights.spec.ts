import { expect, test, type Page } from '@playwright/test'
import { tapPage } from './touch.ts'

const pageOf = (page: Page) => page.getByTestId('page-of')
const pageNum = async (page: Page) => Number((await pageOf(page).textContent())!.split(' of ')[0])

async function openBook(page: Page, title = 'Pride and Prejudice') {
  await page.goto('/')
  await page.getByRole('button', { name: title }).first().tap()
  await expect(page.getByTestId('reader')).toBeVisible()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
  await page.waitForTimeout(400)
}

interface Picked {
  text: string
  x: number
  y: number
}

/**
 * Select a few words of the first paragraph on screen, as a long press and handle drag
 * would. (Chromium's touch emulation can't start a text selection, so the selection is
 * made directly; everything after it is done with taps.)
 */
async function selectWords(page: Page, words = 4, skip = 0): Promise<Picked> {
  const picked = await page.evaluate(
    ([n, skipParas]) => {
      const view = document.querySelector('foliate-view') as any
      for (const { doc } of view.renderer.getContents()) {
        const frame = doc.defaultView.frameElement.getBoundingClientRect()
        const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
        let skipped = 0
        for (let node: Node | null; (node = walker.nextNode()); ) {
          const text = node.textContent ?? ''
          if (text.trim().length < 60) continue
          const m = text.match(new RegExp(`^\\s*((?:\\S+\\s+){${n - 1}}\\S+)`))
          if (!m) continue
          const start = text.indexOf(m[1])
          const r = doc.createRange()
          r.setStart(node, start)
          r.setEnd(node, start + m[1].length)
          const b = r.getClientRects()[0]
          if (!b || b.width === 0) continue
          const x = b.left + frame.left
          const y = b.top + frame.top
          if (x < 0 || x + b.width > innerWidth || y < 60 || y > innerHeight - 80) continue
          if (skipped++ < skipParas) continue
          const sel = doc.getSelection()
          sel.removeAllRanges()
          sel.addRange(r)
          return { text: m[1].replace(/\s+/g, ' '), x: x + b.width / 2, y: y + b.height / 2 }
        }
      }
      return null
    },
    [words, skip] as const,
  )
  expect(picked, 'a paragraph on screen').not.toBeNull()
  await expect(page.getByRole('toolbar', { name: 'Highlight' })).toBeVisible()
  return picked!
}

/** Highlights drawn over the page (they live in a closed shadow root, so ask DevTools). */
async function drawn(page: Page): Promise<{ colors: string[]; notes: number }> {
  const cdp = await page.context().newCDPSession(page)
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true })
  await cdp.detach()
  const colors: string[] = []
  let notes = 0
  const walk = (n: any) => {
    const attrs: string[] = n.attributes ?? []
    for (let i = 0; i < attrs.length; i += 2) {
      if (attrs[i] === 'data-highlight') colors.push(attrs[i + 1])
      if (attrs[i] === 'data-note-mark') notes++
    }
    for (const c of [...(n.children ?? []), ...(n.shadowRoots ?? []), ...(n.contentDocument ? [n.contentDocument] : [])]) walk(c)
  }
  walk(root)
  return { colors, notes }
}

async function closeTracker(page: Page) {
  await page.getByRole('button', { name: 'Close page tracker' }).tap({ position: { x: 200, y: 20 } })
  await expect(page.getByRole('dialog', { name: 'Page tracker' })).toBeHidden()
}

async function openHighlights(page: Page) {
  await page.getByRole('button', { name: 'Show page tracker' }).tap()
  await page.getByRole('dialog', { name: 'Page tracker' }).getByRole('button', { name: 'Highlights' }).tap()
}

test('select text, pick a colour: it is highlighted and listed in the tracker', async ({ page }) => {
  await openBook(page)
  const at = await pageNum(page)
  const picked = await selectWords(page)
  await page.getByRole('button', { name: 'Highlight green' }).tap()

  await expect(page.getByRole('toolbar', { name: 'Highlight' })).toBeHidden()
  await expect.poll(async () => (await drawn(page)).colors).toEqual(['green'])
  expect(await pageNum(page)).toBe(at)

  await openHighlights(page)
  const rows = page.getByTestId('highlight-row')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText(picked.text)
  await expect(rows.first()).toContainText(`page ${at}`)
  await expect(rows.first()).toContainText('Today')
  await expect(page.getByRole('button', { name: 'All 1' })).toBeVisible()
})

test('tap a highlight to add a note and change its colour; filters; tap a row to jump back', async ({ page }) => {
  await openBook(page)
  const at = await pageNum(page)
  const picked = await selectWords(page)
  await page.getByRole('button', { name: 'Highlight yellow' }).tap()
  await expect.poll(async () => (await drawn(page)).colors).toEqual(['yellow'])

  // Tapping the highlight opens its note, and doesn't turn the page.
  await page.touchscreen.tap(picked.x, picked.y)
  const sheet = page.getByRole('dialog', { name: 'Note' })
  await expect(sheet).toBeVisible()
  await expect(sheet.locator('blockquote')).toHaveText(picked.text)
  expect(await pageNum(page)).toBe(at)
  await sheet.getByRole('textbox', { name: 'Note' }).fill('The famous opening line.')
  await sheet.getByRole('radio', { name: 'Blue' }).tap()
  await sheet.getByRole('button', { name: 'Save' }).tap()
  await expect(sheet).toBeHidden()
  await expect.poll(async () => drawn(page)).toEqual({ colors: ['blue'], notes: 1 })

  // A second highlight without a note, further down the page.
  await selectWords(page, 3, 1)
  await page.getByRole('button', { name: 'Highlight pink' }).tap()
  await expect.poll(async () => (await drawn(page)).colors.sort()).toEqual(['blue', 'pink'])

  await openHighlights(page)
  const rows = page.getByTestId('highlight-row')
  await expect(rows).toHaveCount(2)
  await page.getByRole('button', { name: 'With notes 1' }).tap()
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('The famous opening line.')
  await page.getByRole('button', { name: 'Pink' }).tap()
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).not.toContainText('The famous opening line.')
  await page.getByRole('button', { name: 'Green' }).tap()
  await expect(rows).toHaveCount(0)
  await expect(page.getByText('No highlights match.')).toBeVisible()
  await page.getByRole('button', { name: 'All 2' }).tap()
  await expect(rows).toHaveCount(2)

  // Read on a few pages, then jump back from the list.
  await closeTracker(page)
  for (let i = 0; i < 10 && (await pageNum(page)) <= at + 1; i++) {
    await tapPage(page, 0.85)
    await page.waitForTimeout(350)
  }
  expect(await pageNum(page)).toBeGreaterThan(at + 1)
  await openHighlights(page)
  await rows.filter({ hasText: 'The famous opening line.' }).tap()
  await expect(page.getByRole('dialog', { name: 'Page tracker' })).toBeHidden()
  await expect.poll(() => pageNum(page)).toBe(at)
})

test('Note from the toolbar: Cancel keeps nothing, Save keeps it, Delete removes it, and it all survives reopening', async ({ page }) => {
  await openBook(page)
  await selectWords(page)
  await page.getByRole('button', { name: 'Note' }).tap()
  const sheet = page.getByRole('dialog', { name: 'Note' })
  await expect(sheet).toBeVisible()
  // A new highlight has nothing to delete yet.
  await expect(sheet.getByRole('button', { name: 'Delete highlight' })).toBeHidden()
  await sheet.getByRole('button', { name: 'Cancel' }).tap()
  await expect(sheet).toBeHidden()
  expect((await drawn(page)).colors).toEqual([])

  const picked = await selectWords(page)
  await page.getByRole('button', { name: 'Note' }).tap()
  await sheet.getByRole('textbox', { name: 'Note' }).fill('Remember this.')
  await sheet.getByRole('button', { name: 'Save' }).tap()
  await expect.poll(async () => drawn(page)).toEqual({ colors: ['yellow'], notes: 1 })

  // Reopen the book: the highlight and its note are still there.
  await page.getByRole('button', { name: 'Back' }).tap()
  await page.getByText('CONTINUE READING').tap()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
  await expect.poll(async () => drawn(page)).toEqual({ colors: ['yellow'], notes: 1 })
  await openHighlights(page)
  await expect(page.getByTestId('highlight-row')).toContainText('Remember this.')
  await closeTracker(page)

  // Tap it, delete it.
  await page.touchscreen.tap(picked.x, picked.y)
  await expect(sheet.getByRole('textbox', { name: 'Note' })).toHaveValue('Remember this.')
  await sheet.getByRole('button', { name: 'Delete highlight' }).tap()
  await expect(sheet).toBeHidden()
  await expect.poll(async () => (await drawn(page)).colors).toEqual([])
  await openHighlights(page)
  await expect(page.getByTestId('highlight-row')).toHaveCount(0)
  await expect(page.getByText('Press and hold a word, then pick a colour to highlight.')).toBeVisible()
})

test('Copy puts the selected text on the clipboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openBook(page)
  const picked = await selectWords(page, 5)
  await page.getByRole('button', { name: 'Copy' }).tap()
  await expect(page.getByText('Copied.')).toBeVisible()
  await expect(page.getByRole('toolbar', { name: 'Highlight' })).toBeHidden()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(picked.text)
})

/** The renderer's scroll offset: one screen page is the reader width. */
const offset = (page: Page) =>
  page.evaluate(() => Math.round((document.querySelector('foliate-view') as any).renderer.start as number))

test('a tap while text is selected only clears the selection', async ({ page }) => {
  await openBook(page)
  const at = await offset(page)
  await selectWords(page)
  await tapPage(page, 0.85)
  await expect(page.getByRole('toolbar', { name: 'Highlight' })).toBeHidden()
  await page.waitForTimeout(500)
  expect(await offset(page)).toBe(at)
  // The next tap turns the page as usual.
  await tapPage(page, 0.85)
  await expect.poll(() => offset(page)).toBeGreaterThan(at)
})

test('the colour of an existing highlight can be changed by selecting it again', async ({ page }) => {
  await openBook(page)
  await selectWords(page)
  await page.getByRole('button', { name: 'Highlight yellow' }).tap()
  await expect.poll(async () => (await drawn(page)).colors).toEqual(['yellow'])
  await selectWords(page)
  await expect(page.getByRole('button', { name: 'Highlight yellow' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Highlight pink' }).tap()
  await expect.poll(async () => (await drawn(page)).colors).toEqual(['pink'])
  await openHighlights(page)
  await expect(page.getByTestId('highlight-row')).toHaveCount(1)
})

for (const width of [360, 412]) {
  test(`toolbar actions show a full-size icon over a one-line label on a ${width}px screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await openBook(page)
    await selectWords(page)
    const bar = page.getByRole('toolbar', { name: 'Highlight' })
    const box = (await bar.boundingBox())!
    const tops: number[] = []
    for (const name of ['Note', 'Look up', 'Copy']) {
      const button = bar.getByRole('button', { name, exact: true })
      const m = await button.evaluate((b) => {
        const icon = b.querySelector('svg')!.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(b.lastChild!)
        const lines = range.getClientRects().length
        const text = range.getBoundingClientRect()
        const r = b.getBoundingClientRect()
        return { iw: icon.width, ih: icon.height, iTop: icon.top, lines, tLeft: text.left, tRight: text.right, left: r.left, right: r.right }
      })
      expect(m.iw, `${name} icon width`).toBe(16)
      expect(m.ih, `${name} icon height`).toBe(16)
      expect(m.lines, `${name} label lines`).toBe(1)
      expect(m.tLeft, `${name} label fits`).toBeGreaterThanOrEqual(m.left)
      expect(m.tRight, `${name} label fits`).toBeLessThanOrEqual(m.right)
      expect(m.right).toBeLessThanOrEqual(box.x + box.width)
      tops.push(m.iTop)
    }
    // The icons line up.
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(1)
  })
}

/** On-screen boxes of the highlight fill and of its note mark. */
async function noteGeometry(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true })
  let fill: number | undefined
  let mark: number | undefined
  const walk = (n: any) => {
    const attrs: string[] = n.attributes ?? []
    for (let i = 0; i < attrs.length; i += 2) {
      if (attrs[i] === 'data-highlight') fill = n.children?.[0]?.nodeId
      if (attrs[i] === 'data-note-mark') mark = n.nodeId
    }
    for (const c of [...(n.children ?? []), ...(n.shadowRoots ?? []), ...(n.contentDocument ? [n.contentDocument] : [])]) walk(c)
  }
  walk(root)
  const box = async (nodeId: number) => {
    const { model } = await cdp.send('DOM.getBoxModel', { nodeId })
    const xs = model.border.filter((_: number, i: number) => i % 2 === 0)
    const ys = model.border.filter((_: number, i: number) => i % 2 === 1)
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
  }
  const out = { fill: await box(fill!), mark: await box(mark!) }
  await cdp.detach()
  return out
}

test('a note shows as an underline beneath the highlighted words, never over the text beside them', async ({ page }) => {
  await openBook(page)
  await selectWords(page, 1)
  await page.getByRole('button', { name: 'Note' }).tap()
  const sheet = page.getByRole('dialog', { name: 'Note' })
  await sheet.getByRole('textbox', { name: 'Note' }).fill('Underlined.')
  await sheet.getByRole('button', { name: 'Save' }).tap()
  await expect.poll(async () => drawn(page)).toEqual({ colors: ['yellow'], notes: 1 })
  const { fill, mark } = await noteGeometry(page)
  // Within the highlighted word's width, so it can't touch the next word.
  expect(mark.left).toBeGreaterThanOrEqual(fill.left)
  expect(mark.right).toBeLessThanOrEqual(fill.right)
  // Just under the word, in the gap before the next line.
  expect(mark.top).toBeGreaterThanOrEqual(fill.bottom - 1)
  expect(mark.bottom).toBeLessThanOrEqual(fill.bottom + 5)
})
