/* Voicings: the same chord, stacked several ways. Offsets are semitones from the chord's root, and a negative
 * offset is a note taken below the root (a drop), which is how a voicing stops being a block.
 */

/** The chord as close position: the intervals we already store. */
export const close = (intervals) => [...intervals].sort((a, b) => a - b)

/** Inversions: rotate the close position, moving each note that falls below the root up an octave. */
export function inversions(intervals) {
  const base = close(intervals)
  const out = []
  for (let i = 0; i < base.length; i++) {
    const rotated = base.slice(i).concat(base.slice(0, i).map((note) => note + 12))
    out.push(rotated.sort((a, b) => a - b))
  }
  return out
}

/** Drop the n-th voice from the top down an octave (drop-2, drop-3). */
export function drop(voicing, n = 2) {
  const notes = [...voicing].sort((a, b) => a - b)
  const index = notes.length - n
  if (index < 0) return notes
  notes[index] -= 12
  return notes.sort((a, b) => a - b)
}

/** Shell: root, seventh and third — the three notes a pianist's left hand actually plays. */
export function shell(intervals) {
  const base = close(intervals)
  const root = base[0] ?? 0
  const third = base[1] ?? root + 4
  const seventh = base[base.length - 1] ?? root + 10
  return [root, seventh, third].sort((a, b) => a - b)
}

/** Quartal: stacked fourths from the root, four notes. */
export const quartal = (intervals) => {
  const root = close(intervals)[0] ?? 0
  return [root, root + 5, root + 10, root + 15]
}

/** Every voicing we offer for a chord, labelled, with the notes as semitone offsets. */
export function voicingsFor(intervals) {
  const base = close(intervals)
  const inv = inversions(base)
  const root = inv[0] ?? base
  const out = [
    { id: 'root', label: 'root position', notes: root },
    { id: 'inv1', label: '1st inversion', notes: inv[1] },
    { id: 'inv2', label: '2nd inversion', notes: inv[2] },
    { id: 'inv3', label: '3rd inversion', notes: inv[3] },
    { id: 'drop2', label: 'drop-2', notes: drop(root, 2) },
    { id: 'drop3', label: 'drop-3', notes: drop(root, 3) },
    { id: 'shell', label: 'shell', notes: shell(base) },
    { id: 'quartal', label: 'quartal', notes: quartal(base) },
  ]
  // A triad has three inversions, not four: keep only the voicings that exist.
  return out.filter((voicing) => Array.isArray(voicing.notes) && voicing.notes.length > 0)
}
