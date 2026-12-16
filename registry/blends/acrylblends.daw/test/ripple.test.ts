/** Ripple edit is pure: clips after the removed one move left by its length; the others stay. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rippleAfterRemoval } from '../frontend/src/audio/ripple.ts'

test('a removal closes the gap for the later clips only', () => {
  // after 'b' (at 4, four seconds long) is removed, only 'c' after it moves left by four seconds
  const clips = [
    { id: 'a', timelineStart: 0 },
    { id: 'c', timelineStart: 8 },
  ]
  const out = rippleAfterRemoval(clips, 4, 4)
  assert.deepEqual(out.map((c) => c.timelineStart), [0, 4])
  assert.deepEqual(out.map((c) => c.id), ['a', 'c'])
  // the input is not touched
  assert.equal(clips[1]!.timelineStart, 8)
})

test('no shift for an empty length, and no clip goes below zero', () => {
  assert.deepEqual(rippleAfterRemoval([{ id: 'a', timelineStart: 3 }], 0, 0), [{ id: 'a', timelineStart: 3 }])
  assert.deepEqual(rippleAfterRemoval([{ id: 'a', timelineStart: 1 }], 0, 5), [{ id: 'a', timelineStart: 0 }])
})
