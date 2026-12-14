import { describe, expect, it } from 'vitest'
import { base64ToBytes, bytesToBase64 } from './files'

describe('base64', () => {
  it('round-trips binary data larger than one chunk', () => {
    const data = new Uint8Array(100_000).map((_, i) => (i * 31) % 256)
    expect(base64ToBytes(bytesToBase64(data))).toEqual(data)
  })
})
