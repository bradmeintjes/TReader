import { expect, test } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const tale = fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'tiny-tale.fb2'))

test.beforeEach(async ({ page }) => {
  // Stand-in book server; the web build downloads with fetch, the APK natively.
  await page.route('https://books.example/**', async (route) => {
    const url = route.request().url()
    if (url.endsWith('/tiny-tale.fb2'))
      return route.fulfill({ body: tale, headers: { 'content-type': 'application/x-fictionbook+xml', 'access-control-allow-origin': '*' } })
    if (url.endsWith('/broken.epub')) return route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' } })
    if (url.endsWith('/fake.epub'))
      return route.fulfill({ body: 'not a book', headers: { 'access-control-allow-origin': '*' } })
    return route.abort()
  })
  await page.goto('/')
  await expect(page.locator('.grid').getByRole('button')).toHaveCount(2, { timeout: 15_000 })
})

async function addLink(page: import('@playwright/test').Page, url: string) {
  await page.getByRole('button', { name: 'Add book' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add books' })
  await sheet.getByPlaceholder('Magnet link or link to a book').fill(url)
  return sheet
}

test('the Add sheet explains links and blocks bad ones', async ({ page }) => {
  const sheet = await addLink(page, 'https://example.org/page.html')
  await expect(sheet.getByRole('alert')).toHaveText(/Use a magnet link or a link to an EPUB/)
  await expect(sheet.getByRole('button', { name: 'Download book' })).toBeDisabled()
  await sheet.getByPlaceholder('Magnet link or link to a book').fill('https://books.example/a/Emma.epub')
  await expect(sheet.getByText('Direct download, EPUB file.')).toBeVisible()
  await sheet.getByPlaceholder('Magnet link or link to a book').fill('magnet:?xt=urn:btih:5a8ce26e8a19a877d8ccc927fcc18e34e1f5ff67&dn=Emma')
  await expect(sheet.getByText('Magnet link: only the ebooks in it will be downloaded.')).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Download book' })).toBeEnabled()
})

test('a direct link downloads into the library and leaves the list', async ({ page }) => {
  const sheet = await addLink(page, 'https://books.example/shelf/tiny-tale.fb2')
  await sheet.getByRole('button', { name: 'Download book' }).click()
  await expect(page.getByRole('heading', { name: 'Downloads' })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('A Tiny Tale is in your library.')
  await expect(page.getByTestId('download-row')).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to library' }).click()
  await expect(page.getByRole('button', { name: 'A Tiny Tale' })).toBeVisible()
})

test('failures show on the Downloads screen with Retry and a badge', async ({ page }) => {
  let sheet = await addLink(page, 'https://books.example/broken.epub')
  await sheet.getByRole('button', { name: 'Download book' }).click()
  await expect(sheet).toBeHidden()
  const row = page.getByTestId('download-row')
  await expect(row).toContainText('broken')
  await expect(row).toContainText('Server error 500')
  await expect(row.getByRole('button', { name: 'Retry' })).toBeVisible()

  await page.getByRole('button', { name: 'Add a link' }).click()
  sheet = page.getByRole('dialog', { name: 'Add books' })
  await sheet.getByPlaceholder('Magnet link or link to a book').fill('https://books.example/fake.epub')
  await sheet.getByRole('button', { name: 'Download book' }).click()
  const fake = page.getByTestId('download-row').filter({ hasText: 'fake' })
  await expect(fake).toContainText('No valid book file')
  await expect(fake.getByRole('button', { name: 'Retry' })).toBeHidden()
  await expect(sheet).toBeHidden()

  await page.getByRole('button', { name: 'Back to library' }).click()
  await expect(page.getByRole('button', { name: 'Downloads' })).toContainText('2')

  await page.getByRole('button', { name: 'Downloads' }).click()
  await fake.getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByTestId('download-row')).toHaveCount(1)
  // Survives a reload.
  await page.reload()
  await page.getByRole('button', { name: 'Downloads' }).click()
  await expect(page.getByTestId('download-row')).toHaveCount(1)
})

test('a magnet link in the web build explains torrents need the Android app', async ({ page }) => {
  const sheet = await addLink(page, 'magnet:?xt=urn:btih:5a8ce26e8a19a877d8ccc927fcc18e34e1f5ff67&dn=Emma')
  await sheet.getByRole('button', { name: 'Download book' }).click()
  await expect(page.getByTestId('download-row')).toContainText('Torrents need the Android app')
})

/** Put a finished torrent that delivered both demo books into the database, then reload. */
async function seedFinishedTorrent(page: import('@playwright/test').Page, books: number) {
  await page.evaluate(
    (books) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('treader')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const db = open.result
          const keys = db.transaction('books').objectStore('books').getAllKeys()
          keys.onsuccess = () => {
            const ids = keys.result as string[]
            const tx = db.transaction('downloads', 'readwrite')
            tx.objectStore('downloads').put({
              id: 't1',
              kind: 'magnet',
              url: 'magnet:?xt=urn:btih:5a8ce26e8a19a877d8ccc927fcc18e34e1f5ff67&dn=Classics',
              title: 'Classics collection',
              status: 'done',
              progress: 1,
              createdAt: 1,
              finishedAt: 2,
              books,
              delivered: ids.map((id, i) => ({ id, duplicate: false, source: `Classics/${i}.epub` })),
            })
            tx.oncomplete = () => {
              db.close()
              resolve()
            }
            tx.onerror = () => reject(tx.error)
          }
        }
      }),
    books,
  )
  await page.reload()
  await page.getByRole('button', { name: 'Downloads' }).tap()
}

test('a finished torrent stays under Finished and syncs only when books are missing', async ({ page }) => {
  await seedFinishedTorrent(page, 3)
  const row = page.getByTestId('finished-row')
  await expect(page.getByRole('heading', { name: 'FINISHED' })).toBeVisible()
  await expect(row).toContainText('Classics collection')
  await expect(row).toContainText('2 of 3 in library')
  await expect(page.getByText('Nothing downloading.')).toBeHidden()

  // One book is missing, so Sync fetches again (the web build can't run torrents).
  await row.getByRole('button', { name: 'Sync Classics collection' }).tap()
  await expect(page.getByTestId('download-row')).toContainText('Torrents need the Android app')
  await expect(row).toHaveCount(0)
})

test('syncing a complete torrent says so; Forget removes it and keeps the books', async ({ page }) => {
  await seedFinishedTorrent(page, 2)
  const row = page.getByTestId('finished-row')
  await expect(row).toContainText('All 2 books in library')
  await row.getByRole('button', { name: 'Sync Classics collection' }).tap()
  await expect(page.getByRole('status')).toHaveText('All 2 books are already in your library.')
  await expect(row).toContainText('All 2 books in library')

  await page.getByRole('button', { name: 'Back to library' }).tap()
  await expect(page.locator('.grid').getByRole('button')).toHaveCount(2)
  await page.getByRole('button', { name: 'Downloads' }).tap()
  await row.getByRole('button', { name: 'Forget Classics collection' }).tap()
  await expect(row).toHaveCount(0)
  await expect(page.getByText('Nothing downloading.')).toBeVisible()
  await page.getByRole('button', { name: 'Back to library' }).tap()
  await expect(page.locator('.grid').getByRole('button')).toHaveCount(2)
})
