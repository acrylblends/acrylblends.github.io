/** Volume automation is a pure curve: held before the first point, linear between, held after the last. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { automationAt, clampAutomation } from '../frontend/src/audio/automation.ts'

test('with no points the lane plays at its own volume', () => {
  assert.equal(automationAt(undefined, 3), 1)
  assert.equal(automationAt([], 3), 1)
})

test('a curve is held at its ends and linear between its points', () => {
  const curve = [{ timeSec: 2, value: 1 }, { timeSec: 6, value: 0 }]
  assert.equal(automationAt(curve, 0), 1)
  assert.equal(automationAt(curve, 4), 0.5)
  assert.equal(automationAt(curve, 10), 0)
})

test('points out of order are fine and values are clamped to a fader range', () => {
  const curve = [{ timeSec: 6, value: 0.2 }, { timeSec: 2, value: 0.8 }]
  assert.ok(Math.abs(automationAt(curve, 4) - 0.5) < 1e-9)
  assert.equal(clampAutomation(9), 1.5)
  assert.equal(clampAutomation(-2), 0)
  assert.equal(clampAutomation(Number.NaN), 1)
})
