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

/** Rootless: the root is assumed by the bass; the chord is the upper structure plus the ninth. */
export function rootless(intervals) {
  const base = close(intervals).filter((note) => note !== close(intervals)[0])
  const ninth = (base.length > 0 ? close(intervals)[1] : 4) + 12
  return [...base, ninth].sort((a, b) => a - b)
}

/** So What: the third, fifth, seventh and ninth of a minor seventh — the McCoy Tyner stack. */
export const soWhat = (intervals) => {
  const base = close(intervals)
  const third = base[1] ?? 3
  const fifth = base[2] ?? 7
  const seventh = base[base.length - 1] ?? 10
  return [third, fifth, seventh, third + 11].sort((a, b) => a - b)
}

/** Add a tension (9, 11, 13) when the scale holds it, leaving the chord a chord. */
export function withTensions(intervals, scaleIntervals, max = 2) {
  const pcs = new Set(close(intervals).map((n) => ((n % 12) + 12) % 12))
  const root = close(intervals)[0] ?? 0
  const added = []
  for (const degree of [2, 5, 9]) {
    const semitone = root + degree
    if (pcs.has(semitone % 12)) continue
    if (!scaleIntervals.some((s) => ((s % 12) + 12) % 12 === semitone % 12)) continue
    added.push(semitone)
    if (added.length >= max) break
  }
  return [...close(intervals), ...added].sort((a, b) => a - b)
}

/** The sum of the nearest-note distances between two voicings — the movement a player would feel. */
export function movement(a, b) {
  if (a.length === 0 || b.length === 0) return 0
  return a.reduce((sum, note) => sum + Math.min(...b.map((other) => Math.abs(note - other))), 0)
}

/**
 * A progression voiced for smooth leading: each bar takes the voicing of the chord that moves least from the bar
 * before. Candidates are the inversions of the chord's close position (and a drop-2 for the richer chords).
 */
export function voiceLead(progression) {
  const out = []
  let previous = null
  for (const raw of progression) {
    const intervals = Array.isArray(raw) ? raw : raw?.intervals ?? raw?.numbers ?? []
    const closePosition = close(intervals)
    const candidates = [
      { label: 'root', notes: inversions(closePosition)[0] ?? closePosition },
      { label: '1st inv', notes: inversions(closePosition)[1] },
      { label: '2nd inv', notes: inversions(closePosition)[2] },
      { label: 'drop-2', notes: drop(closePosition, 2) },
    ].filter((candidate) => Array.isArray(candidate.notes) && candidate.notes.length > 0)
    let best = candidates[0]
    if (previous !== null) {
      best = candidates.reduce((chosen, candidate) => (movement(previous, candidate.notes) < movement(previous, chosen.notes) ? candidate : chosen))
    }
    out.push({ label: best.label, notes: best.notes, movementFromPrevious: previous === null ? 0 : movement(previous, best.notes) })
    previous = best.notes
  }
  return out
}
