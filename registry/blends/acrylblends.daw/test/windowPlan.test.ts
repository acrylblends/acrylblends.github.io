/** Windowed decoding: the windows a long range splits into, and which ones the playhead needs. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WINDOW_AHEAD_SEC, WINDOW_SEC, windowStartAt, windowStarts, windowsNeeded, type WindowPlan } from '../frontend/src/audio/windowPlan.ts'

test('a long range splits into windows of at most 30 s', () => {
  assert.equal(WINDOW_SEC, 30)
  assert.equal(WINDOW_AHEAD_SEC, 20)
  assert.deepEqual(windowStarts(0, 70), [{ start: 0, end: 30 }, { start: 30, end: 60 }, { start: 60, end: 70 }])
  assert.deepEqual(windowStarts(10, 40), [{ start: 10, end: 40 }])
  assert.deepEqual(windowStarts(5, 5), [])
  // a WAV window may start a hair before its nominal start (frame alignment): still the same split
  assert.deepEqual(windowStarts(2, 62, 30), [{ start: 2, end: 32 }, { start: 32, end: 62 }])
})

test('the playhead asks only for windows inside its look-ahead and never twice', () => {
  const plan: WindowPlan = { url: '/api/tracks/9/audio', fromSec: 0, toSec: 70, windowSec: 30, loaded: new Set([0]) }
  assert.deepEqual(windowsNeeded(plan, 0), [])
  assert.deepEqual(windowsNeeded(plan, 9), []) // 9 + 20 = 29 < 30
  assert.deepEqual(windowsNeeded(plan, 10), [{ start: 30, end: 60 }])
  assert.deepEqual(windowsNeeded(plan, 40), [{ start: 30, end: 60 }, { start: 60, end: 70 }])
  plan.loaded.add(30)
  assert.deepEqual(windowsNeeded(plan, 40), [{ start: 60, end: 70 }])
  plan.loaded.add(60)
  assert.deepEqual(windowsNeeded(plan, 65), [])
  // a plan starting later: windows before the playhead are not asked for
  const later: WindowPlan = { url: 'x', fromSec: 100, toSec: 200, windowSec: 30, loaded: new Set() }
  assert.deepEqual(windowsNeeded(later, 0), [])
  assert.deepEqual(windowsNeeded(later, 120), [{ start: 100, end: 130 }, { start: 130, end: 160 }])
})

test('a time sits in the window that starts at or before it', () => {
  assert.equal(windowStartAt(0, 0), 0)
  assert.equal(windowStartAt(29.9, 0), 0)
  assert.equal(windowStartAt(30, 0), 30)
  assert.equal(windowStartAt(100, 2), 92)
  assert.equal(windowStartAt(0, 2), 2)
})
