import { beforeEach, describe, expect, it } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import { resetDbForTests } from './db'
import { appSettings } from './settings.svelte'

beforeEach(async () => {
  await resetDbForTests()
  globalThis.indexedDB = new IDBFactory()
})

describe('app settings', () => {
  it('follows the system by default', async () => {
    await appSettings.load()
    expect(appSettings.darkMode).toBe('system')
    appSettings.systemDark = true
    expect(appSettings.theme).toBe('dark')
    appSettings.systemDark = false
    expect(appSettings.theme).toBe('light')
  })

  it('cycles Auto -> On -> Off and persists', async () => {
    await appSettings.load()
    await appSettings.cycleDarkMode()
    expect(appSettings.theme).toBe('dark')
    await appSettings.cycleDarkMode()
    expect(appSettings.theme).toBe('light')
    await appSettings.load()
    expect(appSettings.darkMode).toBe('off')
  })
})
