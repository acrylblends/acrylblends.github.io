import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TRANSFORMS, develop, plan } from '../plugins/composer/motif.js'

const hook = [
  { degree: 0, start: 0, duration: 1 },
  { degree: 2, start: 1, duration: 1 },
  { degree: 1, start: 2, duration: 1 },
  { degree: 4, start: 3, duration: 1 },
]

test('repeat plays the line again after itself', () => {
  const doubled = develop(hook, 'repeat')
  assert.equal(doubled.length, 8)
  assert.deepEqual(doubled.slice(4).map((n) => n.start), [4, 5, 6, 7])
  assert.deepEqual(doubled.slice(4, 7).map((n) => n.degree), [0, 2, 1])
})

test('transpose moves every degree in the scale and wraps at the top', () => {
  const up = develop(hook, 'transpose', { steps: 2, scaleSize: 7 })
  assert.deepEqual(up.map((n) => n.degree), [2, 4, 3, 6])
  const wrap = develop([{ degree: 6, start: 0, duration: 1 }], 'transpose', { steps: 2, scaleSize: 7 })
  assert.equal(wrap[0]?.degree, 1, 'degree 8 wraps to 1')
})

test('invert mirrors the shape and retrograde reads it backwards', () => {
  assert.deepEqual(develop(hook, 'invert', { scaleSize: 7 }).map((n) => n.degree), [6, 4, 5, 2])
  const back = develop(hook, 'retrograde')
  assert.deepEqual(back.map((n) => n.degree), [4, 1, 2, 0])
  assert.deepEqual(back.map((n) => n.start), [0, 1, 2, 3], 'the timings still run forward')
})

test('a sequence stacks copies higher and later', () => {
  const repeated = develop(hook, 'sequence', { repeats: 3, steps: 1, scaleSize: 7 })
  assert.equal(repeated.length, 12)
  assert.deepEqual(repeated.slice(4, 8).map((n) => n.degree), [1, 3, 2, 5])
  assert.deepEqual(repeated.slice(4, 5).map((n) => n.start), [4])
  assert.deepEqual(repeated.slice(8, 9).map((n) => n.start), [8])
})

test('a plan lays the transforms end to end and every transform is named', () => {
  const sections = plan(hook)
  assert.deepEqual(sections.map((s) => s.kind), TRANSFORMS)
  assert.equal(sections[1]?.notes[0]?.start, 8, 'repeat doubled the line, so the next transform starts at 8')
  assert.deepEqual(develop([], 'invert'), [])
  assert.deepEqual(plan([]), [])
})
