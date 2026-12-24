/** The harmony tools' logic: chords, identify, scales, keys, moods and our own pack — without an engine. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chordInfo, identifyNumbersInfo, keysOfProgression, moodInfo, packInfo, progressionChords, resolveModeId, resolveRoot, scalesForInfo } from '../plugins/daw-tools/harmonyTools.ts'

test('a chord reads to numbers and relative numbers; numbers identify to chords, keys and scales', () => {
  const chord = chordInfo('Cm7')
  assert.equal(chord.rootName, 'C')
  assert.deepEqual(chord.numbers, [1, 4, 8, 11])
  assert.deepEqual(chord.intervals, [0, 3, 7, 10])
  assert.throws(() => chordInfo('nope'), /cannot read/)
  const id = identifyNumbersInfo([1, 5, 8, 11])
  assert.ok(id.chords.some((c) => c.name === 'C7'))
  assert.ok(id.keys.length > 0)
  assert.ok(id.keys.every((k) => typeof k.key === 'string' && typeof k.score === 'number'))
  assert.ok(scalesForInfo({ numbers: [1, 5, 8] }).scales.length > 0)
  const fromChord = scalesForInfo({ chord: 'C' })
  assert.deepEqual(fromChord.numbers, [1, 5, 8])
  assert.ok(fromChord.scales.some((s) => s.name === 'Ionian' && s.root === 1))
})

test('a progression gives its keys with numerals; moods give a recipe or the list', () => {
  const keys = keysOfProgression('C G Am F')
  assert.deepEqual(keys.chords.map((c) => c.symbol), ['C', 'G', 'Am', 'F'])
  assert.equal(keys.keys[0]!.key, 'C Ionian')
  assert.deepEqual(keys.keys[0]!.romans, ['I', 'V', 'vi', 'IV'])
  assert.deepEqual(progressionChords('C, Am | F').chords.map((c) => c.name), ['C', 'Am', 'F'])
  assert.deepEqual(progressionChords('C X').unreadable, ['X'])

  const recipe = moodInfo({ mood: 'sad', root: 10 })
  assert.ok('progression' in recipe)
  if ('progression' in recipe) {
    assert.equal(recipe.mode, 'Aeolian')
    assert.equal(recipe.bpm, 72)
    assert.equal(recipe.key, 'A')
    assert.deepEqual(recipe.progression.names, ['Am', 'F', 'Dm', 'Em'])
    assert.equal(recipe.progression.romans.join(' '), 'i VI iv v')
  }
  const list = moodInfo({})
  assert.ok('moods' in list && list.moods.length === 5)
  assert.throws(() => moodInfo({ mood: 'wild' }), /no mood/)
  const surprised = moodInfo({ surprise: true })
  assert.ok('id' in surprised && surprised.bpm > 0)
})

test('the pack: chords and progressions, keyed and filtered; a key resolves by name or number', () => {
  assert.equal(resolveRoot('D'), 3)
  assert.equal(resolveRoot(2), 2)
  assert.equal(resolveModeId('dorian'), 'major:1')
  assert.equal(resolveModeId('major:3'), 'major:3')
  assert.throws(() => resolveRoot('H'), /unknown key/)
  assert.throws(() => resolveModeId('nope'), /unknown mode/)
  const chords = packInfo({ kind: 'chords', root: 'C', query: 'maj7', limit: 3 })
  assert.equal(chords.kind, 'chords')
  assert.ok(chords.showing > 0 && chords.showing <= 3)
  assert.ok(chords.items.every((c) => String(c.name).toLowerCase().includes('maj7')))
  assert.equal(chords.pack.chords, 264)
  const progs = packInfo({ root: 2, mode: 'Dorian', bars: 4, limit: 5 })
  assert.equal(progs.kind, 'progressions')
  assert.equal(progs.total, 343)
  assert.equal(progs.mode, 'Dorian')
  assert.equal(progs.showing, 5)
  assert.ok(progs.items.every((p) => String(p.romans).startsWith('i')))
  const three = packInfo({ root: 1, bars: 3, limit: 2 })
  assert.equal(three.total, 49)
})
