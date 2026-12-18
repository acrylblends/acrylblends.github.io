/** The falling-note roll: lanes, the window ahead of the playhead, the bars and the lit lanes. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ROLL_SLOTS, ROLL_WINDOW_SECONDS, rollBarsFor, rollEndsAt, rollItemsFromProject, rollLaneCenter, rollLaneOf, rollLaneWidth, rollSoundingLanes, rollVisible, rollYForTime } from '../frontend/src/utils/roll.ts'

test('a note falls into the lane of its pitch class; C is lane 0', () => {
  assert.equal(ROLL_SLOTS, 12)
  assert.equal(ROLL_WINDOW_SECONDS, 4)
  assert.equal(rollLaneOf(60), 0)
  assert.equal(rollLaneOf(61), 1)
  assert.equal(rollLaneOf(72), 0)
  assert.equal(rollLaneOf(59), 11)
  assert.equal(rollLaneOf(-1), 11)
  assert.equal(rollLaneCenter(0, 240), 10)
  assert.equal(rollLaneCenter(11, 240), 230)
  assert.equal(rollLaneWidth(240), 20)
  assert.equal(rollYForTime(10, 10, 100), 100)
  assert.equal(rollYForTime(12, 10, 100), 50)
  assert.equal(rollYForTime(10, 10, 100) - rollYForTime(11, 10, 100), 25)
})

test('only notes sounding now or starting in the window are drawn, and they shrink to the window', () => {
  const items = [
    { lane: 0, start: -1, duration: 1 }, // ended
    { lane: 2, start: 2.5, duration: 1 }, // inside
    { lane: 4, start: 4, duration: 2 }, // starts at the window's edge
    { lane: 5, start: 7, duration: 1 }, // beyond
  ]
  assert.deepEqual(rollVisible(items, 2).map((i) => i.lane), [2, 4])
  const bars = rollBarsFor(items, 2, 240, 100)
  assert.equal(bars.length, 2)
  const inWindow = bars.find((b) => b.lane === 2)!
  // 2.5 s → 3.5 s of a 4 s window at 2 s: y 62.5 to 87.5, 25 px tall (100 px / 4 s = 25 px a second)
  assert.ok(Math.abs(inWindow.y - 62.5) < 1e-9)
  assert.ok(Math.abs(inWindow.height - 25) < 1e-9)
  assert.equal(inWindow.sounding, false)
  const sounding = rollBarsFor([{ lane: 0, start: 1, duration: 2 }], 2, 240, 100)
  assert.equal(sounding[0]!.sounding, true)
  // a note that started 1 s ago and ends 1 s ahead: from y 75 down to the playhead line at 100
  assert.ok(Math.abs(sounding[0]!.y - 75) < 1e-9, 'a note already sounding ends at the playhead line')
  assert.ok(Math.abs(sounding[0]!.y + sounding[0]!.height - 100) < 1e-9)
})

test('the lit lanes and the end of the piece', () => {
  const items = [{ lane: 0, start: 1, duration: 1 }, { lane: 4, start: 1.5, duration: 2 }, { lane: 4, start: 10, duration: 1 }]
  assert.deepEqual([...rollSoundingLanes(items, 1.7)], [0, 4])
  assert.deepEqual([...rollSoundingLanes(items, 3.4)], [4])
  assert.deepEqual([...rollSoundingLanes(items, 9)], [])
  assert.equal(rollEndsAt(items), 11)
})

test('a project’s MIDI clips become roll items at their timeline positions; audio lanes are ignored', () => {
  const project = {
    lanes: [
      { clips: [{ type: 'midi', timelineStart: 2, trimStart: 0, notes: [{ note: 60, startSec: 0.5, durationSec: 0.25 }, { note: 64, startSec: 1, durationSec: 0.5 }] }] },
      { clips: [{ type: 'audio', timelineStart: 0, notes: [{ note: 72, startSec: 0, durationSec: 4 }] }] },
    ],
  }
  assert.deepEqual(rollItemsFromProject(project), [
    { lane: 0, start: 2.5, duration: 0.25 },
    { lane: 4, start: 3, duration: 0.5 },
  ])
})
