import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hooksOnGroove } from '../plugins/composer/hooks.js'

test('a note lands on every onset and none on a rest', () => {
  const groove = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0] // son clave 3-2
  const takes = hooksOnGroove(groove, { count: 4 })
  assert.equal(takes.length, 4)
  for (const take of takes) {
    assert.equal(take.notes.length, 5)
    const onsets = take.notes.map((note) => note.onset)
    assert.deepEqual(onsets, [0, 3, 6, 11, 14])
    assert.ok(take.notes.every((note) => groove[note.onset] === 1), 'never on a rest')
    assert.ok(take.notes.every((note) => note.steps > 0))
  }
})

test('the same seed gives the same take, another seed another take', () => {
  const groove = [1, 0, 0, 1, 0, 0, 1, 0]
  assert.deepEqual(hooksOnGroove(groove, { seed: 7 }), hooksOnGroove(groove, { seed: 7 }))
  assert.notDeepEqual(hooksOnGroove(groove, { seed: 7 })[1]?.notes, hooksOnGroove(groove, { seed: 8 })[1]?.notes)
})

test('degrees stay in the scale, the contour labels the take, an empty groove is empty', () => {
  const takes = hooksOnGroove([1, 0, 1, 0, 1, 0, 1, 0], { scaleSize: 5 })
  for (const take of takes) {
    assert.ok(take.notes.every((note) => note.degree >= 0 && note.degree <= 4))
    assert.match(take.label, /groove/)
  }
  assert.deepEqual(hooksOnGroove([0, 0, 0, 0]), [])
  assert.equal(hooksOnGroove([1, 0, 0, 0, 0, 0, 0, 0])[0]?.notes.length, 1, 'one onset, one note')
})
