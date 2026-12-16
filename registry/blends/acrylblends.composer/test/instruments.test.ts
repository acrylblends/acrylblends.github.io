import assert from 'node:assert/strict'
import { test } from 'node:test'
import { INSTRUMENTS, defaultInstrument, instrumentOf } from '../plugins/composer/instruments.js'

test('a track always resolves to an instrument, even with a bad id', () => {
  assert.equal(instrumentOf('epiano').label, 'Electric piano')
  assert.equal(instrumentOf('nope').id, 'piano')
})

test('the piano is the sampled one; the others are partials', () => {
  assert.equal(instrumentOf('piano').kind, 'sampled')
  for (const id of ['epiano', 'bass', 'strings']) {
    const instrument = instrumentOf(id)
    assert.equal(instrument.kind, 'synth')
    assert.ok(instrument.waves.length >= 2)
    assert.ok(instrument.waves.every((w) => w.gain > 0 && w.ratio > 0))
  }
})

test('defaults: a bass track gets the bass, everything else the piano', () => {
  assert.equal(defaultInstrument('bass'), 'bass')
  assert.equal(defaultInstrument('chords'), 'piano')
  assert.equal(defaultInstrument('melody'), 'piano')
  assert.equal(INSTRUMENTS.length, 4)
})
