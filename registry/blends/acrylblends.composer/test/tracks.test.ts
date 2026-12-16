import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultTracks, effectiveGain, parse, serialize, setGain, toggleMute } from '../plugins/composer/tracks.js'

test('four tracks start at full gain and unmuted', () => {
  const tracks = defaultTracks()
  assert.deepEqual(tracks.map((t) => t.id), ['chords', 'bass', 'drums', 'melody'])
  assert.ok(tracks.every((t) => t.gain === 1 && t.mute === false))
})

test('muting silences a part without losing its fader', () => {
  let tracks = setGain(defaultTracks(), 'bass', 0.5)
  assert.equal(effectiveGain(tracks.find((t) => t.id === 'bass')), 0.5)
  tracks = toggleMute(tracks, 'bass')
  const bass = tracks.find((t) => t.id === 'bass')
  assert.equal(effectiveGain(bass), 0)
  assert.equal(bass?.gain, 0.5, 'the fader is still where it was')
  assert.equal(effectiveGain(tracks.find((t) => t.id === 'chords')), 1, 'other parts unaffected')
})

test('gains are clamped, and a stored payload round-trips', () => {
  const tracks = setGain(defaultTracks(), 'drums', 4)
  assert.equal(tracks.find((t) => t.id === 'drums')?.gain, 1)
  const round = parse(JSON.parse(JSON.stringify(serialize(tracks))))
  assert.deepEqual(round, tracks)
})

test('a broken or old payload falls back to the defaults', () => {
  assert.deepEqual(parse(undefined), defaultTracks())
  assert.deepEqual(parse('nonsense'), defaultTracks())
  assert.deepEqual(parse([{ id: 'bass', gain: 0.25, mute: true }])[1], { id: 'bass', label: 'Bass', instrument: 'upright', gain: 0.25, mute: true })
})
