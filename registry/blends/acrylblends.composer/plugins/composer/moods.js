/* Moods and progressions: what to play, not how to play it. Pure data and arithmetic, so it can be tested.
 *
 * A mood is a scale, a tempo and a progression written as scale degrees (0 = the tonic). Degrees rather than Roman
 * numerals, because the numeral's case depends on the mode: degree 1 is "ii" in a major key and "II" in Phrygian.
 */

/** The moods the page offers: each sets a scale, a tempo and a progression. */
export const MOODS = [
  { id: 'happy', label: 'Happy', scaleId: 'major:0', bpm: 108, degrees: [0, 4, 5, 3], hint: 'Ionian, bright and resolved' },
  { id: 'sad', label: 'Sad', scaleId: 'major:5', bpm: 72, degrees: [0, 5, 3, 4], hint: 'Aeolian, the natural minor' },
  { id: 'dark', label: 'Dark', scaleId: 'major:2', bpm: 84, degrees: [0, 3, 6, 4], hint: 'Phrygian, the flat second' },
  { id: 'epic', label: 'Epic', scaleId: 'major:3', bpm: 96, degrees: [0, 4, 5, 3], hint: 'Lydian, the sharp fourth' },
  { id: 'dreamy', label: 'Dreamy', scaleId: 'major:1', bpm: 88, degrees: [0, 3, 0, 6], hint: 'Dorian, minor with a natural sixth' },
]

/** The modes offered beside the moods: the seven of the major scale, by name. */
export const MODES = [
  { id: 'major:0', label: 'Ionian' },
  { id: 'major:1', label: 'Dorian' },
  { id: 'major:2', label: 'Phrygian' },
  { id: 'major:3', label: 'Lydian' },
  { id: 'major:4', label: 'Mixolydian' },
  { id: 'major:5', label: 'Aeolian' },
  { id: 'major:6', label: 'Locrian' },
]

export function moodById(id) {
  return MOODS.find((mood) => mood.id === id) ?? null
}

/** The degrees a mood asks for, checked against a seven-note scale. */
export function degreesOf(mood) {
  return mood.degrees.filter((degree) => Number.isInteger(degree) && degree >= 0 && degree <= 6)
}

/** A mood's progression as chord rows of a key: `{ roman, name, numbers }` for each degree. */
export function chordsFor(key, mood) {
  const rows = key?.sevenths ?? key?.triads ?? []
  return degreesOf(mood)
    .map((degree) => rows[degree])
    .filter((row) => row !== undefined)
    .map((row) => ({ roman: row.roman, name: row.name, numbers: row.numbers }))
}

/** A random key (1–12) and a random mood, from a `random` that returns 0–1 (injectable for tests). */
export function randomChoice(random = Math.random) {
  const root = Math.floor(random() * 12) + 1
  const mood = MOODS[Math.floor(random() * MOODS.length)] ?? MOODS[0]
  return { root, mood }
}

/** A tempo made sane: whole BPM between 40 and 200. */
export function clampBpm(bpm) {
  const value = Math.round(Number(bpm))
  if (!Number.isFinite(value)) return 100
  return Math.max(40, Math.min(200, value))
}

/** How long one bar lasts at a tempo: four beats of 60/bpm seconds. */
export function barSeconds(bpm) {
  return (60 / clampBpm(bpm)) * 4
}
