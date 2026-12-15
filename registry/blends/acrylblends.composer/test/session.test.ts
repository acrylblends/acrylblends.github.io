import assert from 'node:assert/strict'
import { test } from 'node:test'
import { barAt, barLength, beatSeconds, countInSeconds, faderGain, loopRange, signatureOf, tapTempo } from '../plugins/composer/session.js'

test('a signature sets the bar, and the denominator sets the beat', () => {
  assert.equal(signatureOf('4/4').beats, 4)
  assert.equal(signatureOf('3/4').beats, 3)
  assert.equal(signatureOf('6/8').unit, 8)
  assert.equal(signatureOf('nope').id, '4/4')

  assert.equal(beatSeconds(120, '4/4'), 0.5)
  assert.equal(barLength(120, '4/4'), 2)
  assert.equal(beatSeconds(120, '6/8'), 0.25, 'an eighth at 120 is half a quarter')
  assert.equal(barLength(120, '6/8'), 1.5)
  assert.equal(countInSeconds(120, '4/4', 1), 2)
  assert.equal(countInSeconds(120, '4/4', 2), 4)
  assert.equal(countInSeconds(120, '4/4', 9), 4, 'at most two bars')
})

test('tap tempo averages the intervals and ignores a pause', () => {
  assert.equal(tapTempo([0, 500, 1000, 1500]), 120)
  assert.equal(tapTempo([0, 400]), 150)
  assert.equal(tapTempo([0]), null, 'one tap is not a tempo')
  assert.equal(tapTempo([]), null)
  assert.equal(tapTempo([0, 5000]), null, 'a five-second gap is not a beat')
  assert.equal(tapTempo([0, 100, 5000, 5500]), 200, 'the 4.9 s gap is ignored; 100 ms and 500 ms average to 200 bpm')
})

test('the loop range is clamped and ordered', () => {
  assert.deepEqual(loopRange(3, 6, 8), { from: 3, to: 6, bars: 4 })
  assert.deepEqual(loopRange(6, 3, 8), { from: 3, to: 6, bars: 4 })
  assert.deepEqual(loopRange(0, 99, 8), { from: 1, to: 8, bars: 8 })
})

test('a fader is a curve, and bars are counted from one', () => {
  assert.equal(faderGain(1), 1)
  assert.equal(faderGain(0), 0)
  assert.ok(Math.abs(faderGain(0.5) - 0.33) < 0.01)
  assert.equal(barAt(0, 120), 1)
  assert.equal(barAt(2.1, 120), 2)
  assert.equal(barAt(4.1, 120), 3)
})
