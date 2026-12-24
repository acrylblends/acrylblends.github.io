/** The Harmony score: chord pad, bass, drums — the notes the player and the MIDI export share. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chordMidis, harmonyDrumHits, harmonyPlaybackNotes, harmonyTracks } from '../frontend/src/utils/harmonyScore.ts'
import { borrowedChord } from '../frontend/src/utils/harmonyPack.ts'

const CHORDS = [{ numbers: [1, 5, 8] }, { numbers: [10, 2, 5] }] // C, Am

test('the pad plays one chord per bar at the tempo, the bass follows the chords, the drums the style', () => {
  assert.deepEqual(chordMidis([1, 5, 8]), [60, 64, 67])
  const tracks = harmonyTracks(CHORDS, { bpm: 120, addBass: true, style: 'pop' })
  assert.deepEqual(tracks.map((t) => t.name), ['Chords', 'Bass', 'Drums'])
  const [chords, bass, drums] = tracks
  // 120 BPM → a bar is 2 s: the first chord at 0, the second at 2
  assert.deepEqual(chords!.notes.slice(0, 3).map((n) => [n.note, n.startSec]), [[60, 0], [64, 0], [67, 0]])
  assert.ok(chords!.notes.filter((n) => n.startSec === 2).every((n) => n.note >= 57 && n.note <= 72))
  // the bass is in the low octave and on channel 2
  assert.ok(bass!.notes.every((n) => n.channel === 2 && n.note >= 36 && n.note < 60))
  assert.equal(bass!.notes[0]!.note, 36) // C2
  // the kit is channel 10 with the GM pitches
  assert.ok(drums!.notes.every((n) => n.channel === 10 && [36, 38, 42].includes(n.note)))
  assert.ok(drums!.notes.some((n) => n.startSec > 0))
  // no style, no bass: just the pad; the playback notes are the pad plus the bass
  assert.deepEqual(harmonyTracks(CHORDS, { bpm: 120, addBass: false, style: '' }).map((t) => t.name), ['Chords'])
  assert.ok(harmonyPlaybackNotes(CHORDS, { bpm: 120, addBass: true, style: '' }).filter((n) => n.channel === 2).every((n) => n.note >= 36 && n.note < 60))
  assert.ok(harmonyDrumHits(CHORDS, { bpm: 120, addBass: false, style: 'pop' }).length > 0)
  assert.deepEqual(harmonyDrumHits(CHORDS, { bpm: 120, addBass: false, style: '' }), [])
})

test('the borrowed chords of C: Fm, Ab, Bb, Eb, Db', () => {
  assert.deepEqual(['iv', 'bVI', 'bVII', 'bIII', 'bII'].map((id) => borrowedChord(1, id)!.name), ['Fm', 'G#', 'A#', 'D#', 'C#'])
  const iv = borrowedChord(1, 'iv')!
  assert.equal(iv.roman, 'iv')
  assert.deepEqual(iv.intervals, [0, 3, 7])
  assert.deepEqual(iv.numbers, [6, 9, 1])
  assert.equal(borrowedChord(1, 'nope'), null)
})
