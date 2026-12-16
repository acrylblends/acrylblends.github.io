/** The MP3 tag: an ID3v2.4 header with UTF-8 text frames for the fields that are set. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { id3Tag } from '../frontend/src/audio/id3.ts'

test('the MP3 tag carries the title, artist, comment and encoder', () => {
  const tag = id3Tag({ title: 'Night train', artist: 'Musi', date: '2026-12-16', comment: 'BPM 96', software: 'ACRYLDAW' })
  assert.ok(tag)
  const bytes = tag!
  assert.equal(new TextDecoder().decode(bytes.slice(0, 3)), 'ID3')
  assert.equal(bytes[3], 4)
  const size = ((bytes[6]! & 0x7f) << 21) | ((bytes[7]! & 0x7f) << 14) | ((bytes[8]! & 0x7f) << 7) | (bytes[9]! & 0x7f)
  assert.equal(size, bytes.length - 10)
  const text = new TextDecoder('latin1').decode(bytes)
  for (const id of ['TIT2', 'TPE1', 'TDRC', 'COMM', 'TSSE']) assert.ok(text.includes(id), id)
  assert.ok(text.includes('Night train') && text.includes('Musi') && text.includes('ACRYLDAW'))
})

test('nothing to say means no tag', () => {
  assert.equal(id3Tag(undefined), null)
  assert.equal(id3Tag({ title: '  ' }), null)
})
