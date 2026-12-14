import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'

const grid = (page: Page) => page.locator('.grid')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(grid(page).getByRole('button')).toHaveCount(2, { timeout: 15_000 })
})

test('back up, remove a book, and restore it from the backup', async ({ page }, info) => {
  // Some progress and a setting to carry through the backup.
  await page.getByRole('button', { name: 'Pride and Prejudice' }).click({ button: 'right' })
  await page.getByRole('button', { name: 'Mark as finished' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByTestId('last-backup')).toHaveText('Never backed up')

  const saving = page.waitForEvent('download')
  await page.getByRole('button', { name: /Back up library/ }).click()
  const download = await saving
  expect(download.suggestedFilename()).toMatch(/^TReader-backup-\d{4}-\d{2}-\d{2}\.zip$/)
  const zip = path.join(info.outputDir, download.suggestedFilename())
  await download.saveAs(zip)
  await expect(page.getByRole('status')).toHaveText('Backup saved.')
  await expect(page.getByTestId('last-backup')).toHaveText('Last backup: today')

  await page.getByRole('button', { name: 'Back to library' }).click()
  await page.getByRole('button', { name: 'Pride and Prejudice' }).click({ button: 'right' })
  await page.getByRole('button', { name: 'Remove from library' }).click()
  await expect(grid(page).getByRole('button')).toHaveCount(1)

  await page.getByRole('button', { name: 'Settings' }).click()
  const choosing = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Restore from backup/ }).click()
  await (await choosing).setFiles(zip)
  await expect(page.getByRole('status')).toHaveText('Restored 1 book.')

  await page.getByRole('button', { name: 'Back to library' }).click()
  const pride = page.getByRole('button', { name: 'Pride and Prejudice' })
  await expect(pride).toBeVisible()
  await expect(pride.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
  // The restored file opens.
  await pride.click()
  await expect(page.getByTestId('page-of')).toBeVisible({ timeout: 15_000 })
})

test('a file that is not a backup is refused', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click()
  const choosing = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Restore from backup/ }).click()
  await (await choosing).setFiles(path.join(import.meta.dirname, 'fixtures', 'notes.txt'))
  await expect(page.getByRole('status')).toHaveText('This is not a TReader backup.')
})

test('keep sharing is off until switched on, and survives a reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click()
  const share = page.getByRole('switch', { name: /Keep sharing after download/ })
  await expect(share).toHaveAttribute('aria-checked', 'false')
  await share.click()
  await expect(share).toHaveAttribute('aria-checked', 'true')
  // Let the setting reach IndexedDB before reloading.
  await expect.poll(() => savedSetting(page, 'downloads.keepSharing')).toBe(true)
  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('switch', { name: /Keep sharing after download/ })).toHaveAttribute('aria-checked', 'true')
})

test('book folder shows app storage, and folders need the Android app', async ({ page }) => {
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByTestId('book-folder')).toHaveText('App storage')
  await page.getByRole('button', { name: /Book folder/ }).click()
  await expect(page.getByRole('status')).toHaveText('Book folders need the Android app.')
})

function savedSetting(page: Page, key: string): Promise<unknown> {
  return page.evaluate(
    (k) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('treader')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const get = open.result.transaction('settings').objectStore('settings').get(k)
          get.onsuccess = () => {
            open.result.close()
            resolve(get.result)
          }
          get.onerror = () => reject(get.error)
        }
      }),
    key,
  )
}
