import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DRUM, STYLES, barEvents, sectionEvents, styleById } from '../plugins/composer/patterns.js'

test('every style is a bar of parts, and the ids are unique', () => {
  assert.equal(new Set(STYLES.map((s) => s.id)).size, STYLES.length)
  for (const style of STYLES) {
    for (const beat of [...style.kick, ...style.snare, ...style.hat]) {
      assert.ok(beat >= 0 && beat < 4, `${style.id}: beat ${beat} inside the bar`)
    }
    for (const note of style.bass) assert.ok(note.beat + note.length <= 4)
    for (const note of style.comp) assert.ok(note.beat + note.length <= 4)
  }
  assert.equal(styleById('nope').id, 'block')
})

test('the fourth bar gets a fill, the others do not', () => {
  const pop = styleById('pop')
  assert.deepEqual(barEvents(pop, 0).snare, [1, 3])
  assert.deepEqual(barEvents(pop, 3).snare, [1, 3, 3.75])
  assert.deepEqual(barEvents(pop, 3).kick, [0, 2, 3.5])
})

test('a section is the bars flattened, in order', () => {
  const pop = styleById('pop')
  const events = sectionEvents(pop, 4)
  assert.equal(events.filter((e) => e.role === 'comp').length, 4 * 3)
  assert.equal(events.filter((e) => e.role === 'snare').length, 3 * 2 + 3)
  assert.equal(events.filter((e) => e.role === 'kick').length, 4 * 2 + 1)
  assert.deepEqual(events.filter((e) => e.bar === 0 && e.role === 'kick').map((e) => e.beat), [0, 2])
  assert.deepEqual(DRUM, { kick: 36, snare: 38, hat: 42 })
})
