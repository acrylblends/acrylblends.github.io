/** The WAV header with metadata: a valid RIFF with a LIST/INFO chunk before the samples. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeWav } from '../frontend/src/audio/wavEncoder.ts'

const buffer = { numberOfChannels: 1, sampleRate: 48000, length: 100, getChannelData: () => new Float32Array(100).fill(0.25) } as unknown as AudioBuffer

test('a WAV with metadata carries a LIST/INFO chunk before the samples', async () => {
  const blob = encodeWav(buffer, { title: 'Night train', artist: 'Musi', comment: 'BPM 96', software: 'ACRYLDAW' })
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const text = new TextDecoder('latin1').decode(bytes)
  assert.equal(text.slice(0, 4), 'RIFF')
  assert.equal(text.slice(8, 12), 'WAVE')
  assert.ok(text.includes('LIST') && text.includes('INFO'))
  assert.ok(text.includes('INAM') && text.includes('Night train'))
  assert.ok(text.includes('IART') && text.includes('Musi'))
  assert.ok(text.includes('ISFT') && text.includes('ACRYLDAW'))
  // data follows the info chunk, and the declared sizes are consistent
  const view = new DataView(bytes.buffer)
  assert.equal(view.getUint32(4, true), bytes.length - 8)
  const dataAt = text.indexOf('data')
  assert.ok(dataAt > 40)
  assert.equal(view.getUint32(dataAt + 4, true), 200)
})

test('without metadata the file starts with data at 36 as before', async () => {
  const blob = encodeWav(buffer)
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const text = new TextDecoder('latin1').decode(bytes)
  assert.equal(bytes.length, 244)
  assert.equal(text.slice(36, 40), 'data')
  assert.ok(!text.includes('LIST'))
})
