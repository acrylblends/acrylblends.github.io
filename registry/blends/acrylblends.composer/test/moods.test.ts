import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MOODS, MODES, barSeconds, chordsFor, clampBpm, degreesOf, moodById, moodProfile, randomChoice } from '../plugins/composer/moods.js'

const key = {
  sevenths: [
    { roman: 'I', name: 'Cmaj7', numbers: [1, 5, 8, 12] },
    { roman: 'ii', name: 'Dm7', numbers: [3, 6, 10, 1] },
    { roman: 'iii', name: 'Em7', numbers: [5, 8, 12, 3] },
    { roman: 'IV', name: 'Fmaj7', numbers: [6, 10, 1, 5] },
    { roman: 'V', name: 'G7', numbers: [8, 12, 3, 6] },
    { roman: 'vi', name: 'Am7', numbers: [10, 1, 5, 8] },
    { roman: 'viiø', name: 'Bm7b5', numbers: [12, 3, 6, 10] },
  ],
}

test('every mood uses a mode, a sane tempo and real degrees', () => {
  const ids = new Set(MOODS.map((mood) => mood.id))
  assert.equal(ids.size, MOODS.length, 'ids are unique')
  const modes = new Set(MODES.map((mode) => mode.id))
  for (const mood of MOODS) {
    assert.ok(modes.has(mood.scaleId), `${mood.id} uses a known mode: ${mood.scaleId}`)
    assert.ok(mood.bpm >= 40 && mood.bpm <= 200, `${mood.id} has a playable tempo`)
    assert.ok(degreesOf(mood).length > 0, `${mood.id} asks for some chords`)
    for (const degree of mood.degrees) assert.ok(degree >= 0 && degree <= 6, `${mood.id} degree in range`)
  }
})

test('the seven modes are offered by name', () => {
  assert.deepEqual(MODES.map((mode) => mode.label), ['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian'])
})

test('a mood becomes chords of the key, by degree', () => {
  const sad = moodById('sad')
  assert.ok(sad)
  const chords = chordsFor(key, sad)
  assert.equal(chords.length, 4)
  assert.deepEqual(chords.map((chord) => chord.roman), ['I', 'vi', 'IV', 'V'])
  assert.deepEqual(chords[0], { roman: 'I', name: 'Cmaj7', numbers: [1, 5, 8, 12] })
  assert.deepEqual(chordsFor(key, { ...sad, degrees: [9] }), [], 'a degree outside the scale is dropped')
})

test('the randomiser stays inside the catalogue', () => {
  const zero = randomChoice(() => 0)
  assert.equal(zero.root, 1)
  assert.equal(zero.mood.id, MOODS[0]?.id)
  const almostOne = randomChoice(() => 0.999)
  assert.equal(almostOne.root, 12)
  assert.equal(almostOne.mood.id, MOODS[MOODS.length - 1]?.id)
})

test('tempo and bars are clamped and computed', () => {
  assert.equal(clampBpm(0), 40)
  assert.equal(clampBpm(999), 200)
  assert.equal(clampBpm(Number.NaN), 100)
  assert.equal(barSeconds(120), 2, 'four beats at 120 BPM is two seconds')
  assert.equal(moodById('nope'), null)
})

test('every mood carries a contour, a register and a tempo — the melody side too', () => {
  for (const mood of MOODS) {
    const profile = moodProfile(mood)
    assert.ok(['arch', 'rise', 'fall', 'wave'].includes(profile.contour), `${mood.id} has a contour`)
    assert.ok([-1, 0, 1].includes(profile.register), `${mood.id} has a register`)
    assert.ok(profile.bpm >= 40 && profile.bpm <= 200)
  }
  assert.equal(moodProfile(MOODS.find((m) => m.id === 'sad')).contour, 'fall')
  assert.equal(moodProfile(MOODS.find((m) => m.id === 'sad')).register, -1)
  assert.equal(moodProfile(MOODS.find((m) => m.id === 'epic')).register, 1)
})
