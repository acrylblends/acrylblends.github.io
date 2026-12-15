/* Arranging: the arithmetic of editing a progression and of the chords borrowed from the parallel mode.
 * Pure, so the page can be wrong about pixels but not about chords. A chord is `{ label, numbers }`.
 */

/** Move the item at `from` to `to`, keeping the rest in order. */
export function move(items, from, to) {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return items.slice()
  const copy = items.slice()
  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item)
  return copy
}

/** The item at `index`, again, right after itself. */
export function duplicate(items, index) {
  if (index < 0 || index >= items.length) return items.slice()
  const copy = items.slice()
  copy.splice(index + 1, 0, { ...items[index] })
  return copy
}

/** The item at `index`, gone. */
export function remove(items, index) {
  if (index < 0 || index >= items.length) return items.slice()
  return items.filter((_, at) => at !== index)
}

const shift = (number, semitones) => ((((number - 1 + semitones) % 12) + 12) % 12) + 1
const triad = (root, third) => [root, shift(root, third), shift(root, 7)]

/** The chords a major key borrows from its parallel minor and its neighbours: iv, bVI, bVII, bIII, bII. */
export function borrowed(root) {
  return [
    { label: 'iv', numbers: triad(root + 5 - 1 + 1, 3) },
    { label: 'bVI', numbers: triad(root + 8 - 1 + 1, 4) },
    { label: 'bVII', numbers: triad(root + 10 - 1 + 1, 4) },
    { label: 'bIII', numbers: triad(root + 3 - 1 + 1, 4) },
    { label: 'bII', numbers: triad(root + 1 - 1 + 1, 4) },
  ]
}

/** The numbers of a scale's degrees as MIDI notes an octave above middle C: `[1,3,5]` → `[72,76,79]`. */
export function melodyKeys(scaleNumbers, octave = 12) {
  return scaleNumbers.map((number) => 59 + number + octave)
}

/** Snap a recorded note's time to the nearest grid step (0 disables snapping). */
export function quantize(notes, step) {
  if (!step || step <= 0) return notes.slice()
  return notes.map((note) => ({ ...note, time: Math.round(note.time / step) * step }))
}

/** How long the melody lasts. */
export function melodyEnd(notes) {
  return notes.reduce((end, note) => Math.max(end, note.time + note.duration), 0)
}
