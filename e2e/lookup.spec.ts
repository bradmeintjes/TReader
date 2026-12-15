// Word lookup: select a word, Look up, download the dictionary once, read the definition.
// The browser build uses a small demo set of real WordNet entries in place of the download.
import { expect, test, type Page } from '@playwright/test'
import { drag } from './touch.ts'

async function openBook(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Pride and Prejudice' }).first().tap()
  await expect(page.getByText('Opening…')).toBeHidden({ timeout: 15_000 })
  await page.waitForTimeout(400)
}

/**
 * Select one word on screen, as a long press would (Chromium's touch emulation can't start
 * a selection, so it is made directly; everything after it is done with taps).
 */
async function selectWord(page: Page, word: string) {
  const ok = await page.evaluate((w) => {
    const view = document.querySelector('foliate-view') as any
    for (const { doc } of view.renderer.getContents()) {
      const frame = doc.defaultView.frameElement.getBoundingClientRect()
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
      for (let node: Node | null; (node = walker.nextNode()); ) {
        const text = node.textContent ?? ''
        const at = text.search(new RegExp(`\\b${w}\\b`))
        if (at < 0) continue
        const r = doc.createRange()
        r.setStart(node, at)
        r.setEnd(node, at + w.length)
        const b = r.getBoundingClientRect()
        if (b.left + frame.left < 0 || b.right + frame.left > innerWidth) continue
        doc.getSelection().removeAllRanges()
        doc.getSelection().addRange(r)
        return true
      }
    }
    return false
  }, word)
  expect(ok, `"${word}" on screen`).toBe(true)
  await expect(page.getByRole('toolbar', { name: 'Highlight' })).toBeVisible()
}

async function lookUp(page: Page, word: string) {
  await selectWord(page, word)
  await page.getByRole('button', { name: 'Look up' }).tap()
  const card = page.getByRole('dialog', { name: 'Dictionary' })
  await expect(card).toBeVisible()
  return card
}

async function closeCard(page: Page) {
  const card = page.getByRole('dialog', { name: 'Dictionary' })
  await page.waitForTimeout(250)
  const h = (await card.getByTestId('sheet-handle').boundingBox())!
  await drag(page, { x: h.x + h.width / 2, y: h.y + h.height / 2 }, { x: h.x + h.width / 2, y: h.y + 320 })
  await expect(card).toBeHidden()
}

test('the first look up offers the one-time download, then shows the definition', async ({ page }) => {
  await openBook(page)
  let card = await lookUp(page, 'wife')
  await expect(card.getByRole('heading', { name: 'wife' })).toBeVisible()
  await expect(card.getByText(/downloads once, about \d+ MB/)).toBeVisible()
  await card.getByRole('button', { name: 'Download dictionary' }).tap()
  await expect(card.getByRole('progressbar', { name: 'Dictionary download' })).toBeVisible()
  const defs = card.getByTestId('definitions')
  await expect(defs).toContainText("a married woman; a man's partner in marriage")
  await expect(defs).toContainText('noun')
  await expect(card.getByText('Offline dictionary · WordNet 3.1')).toBeVisible()
  await closeCard(page)

  // Installed now: the next word shows straight away, its own form first, then its base.
  card = await lookUp(page, 'acknowledged')
  await expect(card.getByRole('button', { name: 'Download dictionary' })).toHaveCount(0)
  const sections = card.getByTestId('definitions').locator('section')
  await expect(sections.first()).toContainText('adjective')
  await expect(sections.first()).toContainText('recognized or made known or admitted')
  await expect(sections.nth(1)).toContainText('verb · acknowledge')
})

test('a word the dictionary does not have says so', async ({ page }) => {
  await openBook(page)
  const card = await lookUp(page, 'Bennet')
  await card.getByRole('button', { name: 'Download dictionary' }).tap()
  await expect(card.getByText('No entry for “Bennet”.')).toBeVisible()
})

test('from the card: highlight the word, search the book for it, or open Wikipedia after asking', async ({ page }) => {
  await openBook(page)
  let card = await lookUp(page, 'truth')
  await card.getByRole('button', { name: 'Download dictionary' }).tap()
  await expect(card.getByTestId('definitions')).toContainText('noun')

  await card.getByRole('button', { name: 'Wikipedia' }).tap()
  const prompt = page.getByRole('dialog', { name: 'Open link?' })
  await expect(prompt).toBeVisible()
  await expect(prompt).toContainText('en.wikipedia.org')
  await prompt.getByRole('button', { name: 'Cancel' }).tap()
  await expect(prompt).toBeHidden()

  await card.getByRole('button', { name: 'Highlight' }).tap()
  await expect(card).toBeHidden()
  await page.getByRole('button', { name: 'Show page tracker' }).tap()
  await page.getByRole('dialog', { name: 'Page tracker' }).getByRole('button', { name: 'Highlights' }).tap()
  await expect(page.getByTestId('highlight-row')).toHaveText(/truth/)
  await page.getByRole('button', { name: 'Close page tracker' }).tap({ position: { x: 200, y: 20 } })

  card = await lookUp(page, 'truth')
  await card.getByRole('button', { name: 'In this book' }).tap()
  const search = page.getByRole('dialog', { name: 'Search in book' })
  await expect(search).toBeVisible()
  await expect(search.getByRole('searchbox')).toHaveValue('truth')
  await expect(search.getByText(/^\d+ results$/)).toBeVisible({ timeout: 15_000 })
})

test('Settings shows the dictionary and can remove it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).tap()
  const value = page.getByTestId('dictionary-value')
  await expect(value).toHaveText('Download')
  await page.getByRole('button', { name: /^Dictionary/ }).tap()
  await expect(value).toHaveText(/^\d+ MB$/)
  await expect(page.getByText('Dictionary ready.')).toBeVisible()

  await page.getByRole('button', { name: /^Dictionary/ }).tap()
  const sheet = page.getByRole('dialog', { name: 'Dictionary options' })
  await sheet.getByRole('button', { name: 'Remove dictionary' }).tap()
  await expect(value).toHaveText('Download')
  await expect(page.getByText('Dictionary removed.')).toBeVisible()
})
