import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boldness, writeMelody } from '../plugins/composer/melody.js'

const scale = [1, 3, 5, 6, 8, 10, 12]
const progression = [{ numbers: [1, 5, 8, 12] }, { numbers: [6, 10, 1, 5] }]

test('safe takes land on chord tones on the strong beats and stay in the scale', () => {
  const notes = writeMelody({ progression, scale, bars: 2, seed: 5, bold: 0, density: 4 })
  assert.equal(notes.length, 8, '4 notes a bar, 2 bars')
  for (const note of notes.filter((n) => n.strong)) {
    const chord = progression[(Math.floor(note.start / 4)) % progression.length]
    const number = scale[note.degree]
    assert.ok(chord.numbers.includes(number), `strong beat uses a chord tone (${number} in ${chord.numbers})`)
  }
  assert.ok(notes.every((n) => n.degree >= 0 && n.degree < scale.length))
})

test('the same seed writes the same line; another seed writes another', () => {
  const a = writeMelody({ progression, scale, bars: 2, seed: 11, bold: 0.4 })
  const b = writeMelody({ progression, scale, bars: 2, seed: 11, bold: 0.4 })
  const c = writeMelody({ progression, scale, bars: 2, seed: 12, bold: 0.4 })
  assert.deepEqual(a, b)
  assert.notDeepEqual(a, c)
})

test('bold takes leave the chord more often than safe ones', () => {
  const safe = writeMelody({ progression, scale, bars: 4, seed: 3, bold: 0, density: 4 })
  const bold = writeMelody({ progression, scale, bars: 4, seed: 3, bold: 1, density: 4 })
  assert.ok(boldness(bold, progression, scale) > boldness(safe, progression, scale), 'boldness() separates the ends')
})

test('bars and density set the length, and degenerate input is empty', () => {
  assert.equal(writeMelody({ progression, scale, bars: 4, density: 2 }).length, 8)
  assert.equal(writeMelody({ progression, scale, bars: 1, density: 8 }).length, 8)
  assert.equal(writeMelody({ progression, scale, bars: 2, density: 8 })[7]?.start, 3.5, 'eight notes fill the bar')
  assert.deepEqual(writeMelody({ progression: [], scale }), [])
  assert.deepEqual(writeMelody({ progression, scale: [1] }), [])
  assert.equal(boldness([], progression, scale), 0)
})
