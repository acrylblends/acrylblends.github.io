/** The WAV range arithmetic: header parsing, a header for a slice, and frame-aligned byte ranges. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildWavHeader, parseWavInfo, wavByteRange } from '../frontend/src/audio/wavRange.ts'

function wavBytes(seconds: number, sampleRate = 48000, channels = 2, extraChunk = false): Uint8Array {
  const frames = seconds * sampleRate
  const dataSize = frames * channels * 2
  const extra = extraChunk ? 8 + 12 : 0
  const out = new Uint8Array(44 + extra + dataSize)
  const view = new DataView(out.buffer)
  const write = (at: number, s: string): void => { for (let i = 0; i < s.length; i++) view.setUint8(i + at, s.charCodeAt(i)) }
  write(0, 'RIFF'); view.setUint32(4, 36 + extra + dataSize, true); write(8, 'WAVE')
  let at = 12
  if (extraChunk) {
    write(at, 'LIST'); view.setUint32(at + 4, 12, true); at += 8 + 12
  }
  write(at, 'fmt '); view.setUint32(at + 4, 16, true)
  view.setUint16(at + 8, 1, true); view.setUint16(at + 10, channels, true); view.setUint32(at + 12, sampleRate, true)
  view.setUint32(at + 16, sampleRate * channels * 2, true); view.setUint16(at + 20, channels * 2, true); view.setUint16(at + 22, 16, true)
  at += 24
  write(at, 'data'); view.setUint32(at + 4, dataSize, true)
  return out
}

test('the header is read, including a chunk before fmt', () => {
  const plain = parseWavInfo(wavBytes(2))
  assert.ok(plain)
  assert.equal(plain!.sampleRate, 48000)
  assert.equal(plain!.channels, 2)
  assert.equal(plain!.bits, 16)
  assert.equal(plain!.dataOffset, 44)
  assert.equal(plain!.durationSec, 2)
  const withList = parseWavInfo(wavBytes(2, 48000, 2, true))
  assert.equal(withList!.dataOffset, 44 + 20)
  // not a WAV at all
  assert.equal(parseWavInfo(new Uint8Array(64)), null)
})

test('a range is frame-aligned, clamped, and empty when nothing is inside', () => {
  const info = parseWavInfo(wavBytes(10))!
  const range = wavByteRange(info, 1.00001, 2.5)!
  assert.equal(range.fromSec, 1)
  assert.equal(range.toSec, 2.5)
  assert.equal(range.byteFrom, 44 + 48000 * 4)
  assert.equal(range.byteTo - range.byteFrom, Math.round(1.5 * 48000) * 4)
  // beyond the end clamps
  const tail = wavByteRange(info, 9, 999)!
  assert.equal(tail.toSec, 10)
  // after the end: nothing
  assert.equal(wavByteRange(info, 11, 12), null)
})

test('the fresh header announces the slice size', () => {
  const info = parseWavInfo(wavBytes(10))!
  const header = buildWavHeader(info, 1234)
  assert.equal(String.fromCharCode(...header.slice(0, 4)), 'RIFF')
  const view = new DataView(header.buffer)
  assert.equal(view.getUint32(4, true), 36 + 1234)
  assert.equal(view.getUint32(40, true), 1234)
  assert.equal(view.getUint16(22, true), 2)
})
