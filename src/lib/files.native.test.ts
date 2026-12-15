import { beforeEach, describe, expect, it, vi } from 'vitest'

// On Android a book is saved in small pieces, never as one huge base64 string.
const calls: { op: string; data: string }[] = []
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, convertFileSrc: (s: string) => s },
  registerPlugin: () => ({ adopt: async () => calls.push({ op: 'adopt', data: '' }) }),
}))
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Filesystem: {
    mkdir: async () => {},
    writeFile: async ({ data }: { data: string }) => calls.push({ op: 'write', data }),
    appendFile: async ({ data }: { data: string }) => calls.push({ op: 'append', data }),
  },
}))

const { bookFiles, base64ToBytes } = await import('./files')

describe('bookFiles.write on Android', () => {
  beforeEach(() => {
    calls.length = 0
  })

  it('writes a big book in pieces that rebuild the same bytes', async () => {
    const data = new Uint8Array(1_300_000).map((_, i) => (i * 7) % 256)
    await bookFiles.write('x.epub', data)
    expect(calls.map((c) => c.op)).toEqual(['write', 'append', 'append', 'adopt'])
    const parts = calls.filter((c) => c.op !== 'adopt').map((c) => base64ToBytes(c.data))
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThanOrEqual(512 * 1024)
    const joined = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
    let at = 0
    for (const p of parts) joined.set(p, (at += p.length) - p.length)
    expect(joined).toEqual(data)
  })

  it('still creates the file for an empty book', async () => {
    await bookFiles.write('empty.pdf', new Uint8Array())
    expect(calls.map((c) => c.op)).toEqual(['write', 'adopt'])
  })
})
