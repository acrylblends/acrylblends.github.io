/** The byte-level WAV encoder the worker uses: the same RIFF/INFO layout as the main-thread one. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeWavBytes } from '../frontend/src/audio/wavBytes.ts'

test('channel data becomes a valid WAV with tags', () => {
  const left = new Float32Array([0.5, -0.5, 0, 1])
  const right = new Float32Array([0, 0.25, -1, -0.25])
  const bytes = encodeWavBytes([left, right], 48000, { title: 'Night train', software: 'ACRYLDAW' })
  const text = new TextDecoder('latin1').decode(bytes)
  assert.equal(text.slice(0, 4), 'RIFF')
  assert.equal(text.slice(8, 12), 'WAVE')
  assert.ok(text.includes('LIST') && text.includes('INFO') && text.includes('Night train'))
  const view = new DataView(bytes.buffer)
  assert.equal(view.getUint16(22, true), 2) // channels
  assert.equal(view.getUint32(24, true), 48000)
  assert.equal(view.getUint32(4, true), bytes.length - 8)
  // samples: 4 frames, 2 channels, 16-bit = 16 bytes after the data header
  const dataAt = text.indexOf('data')
  assert.equal(view.getUint32(dataAt + 4, true), 16)
  assert.equal(bytes.length, dataAt + 8 + 16)
  assert.ok(Math.abs(view.getInt16(dataAt + 8, true) - 0x3fff) <= 1, 'first sample is half scale')
})

test('without metadata the data chunk follows the 44-byte header', () => {
  const bytes = encodeWavBytes([new Float32Array(10)], 44100)
  assert.equal(bytes.length, 44 + 20)
  assert.equal(new TextDecoder('latin1').decode(bytes.slice(36, 40)), 'data')
})
