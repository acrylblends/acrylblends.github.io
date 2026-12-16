/** The render signature changes when what you hear changes, and not for an operational no-op. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderSignature } from '../frontend/src/utils/renderCache.ts'

const lane = (notes: number[]) => ({ lanes: [{ id: 'l1', name: 'A', clips: [{ id: 'c1', type: 'midi', timelineStart: 0, notes }], settings: { volume: 1 }, automation: [] }], bpm: 100, master: { volume: 1 } })

test('the same project hashes the same, regardless of clip ids or view state', () => {
  const a = lane([60, 64])
  const b = lane([60, 64])
  b.lanes[0]!.clips[0]!.id = 'some-other-id'
  assert.equal(renderSignature(a), renderSignature(b))
  const withView = { ...a, pxPerSecond: 80, rippleEdit: true } as const
  assert.equal(renderSignature(a), renderSignature(withView))
})

test('a note, a setting or a section changes the signature', () => {
  const base = lane([60, 64])
  assert.notEqual(renderSignature(base), renderSignature(lane([60, 67])))
  const louder = JSON.parse(JSON.stringify(base)) as { lanes: [{ settings: { volume: number } }] }
  louder.lanes[0].settings.volume = 0.5
  assert.notEqual(renderSignature(base), renderSignature(louder))
  const withSection = { ...base, sections: [{ id: 's', startSec: 0, endSec: 4 }] }
  assert.notEqual(renderSignature(base), renderSignature(withSection))
})
