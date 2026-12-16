/* Note patterns: a line through a chord (or a scale), ordered, celled, registered, repeated through a chart. Numbers
 * are pitch classes 1-12; the register is octaves, so a note is always { note, octave }.
 */

const mod = (n) => ((((n - 1) % 12) + 12) % 12)

/** The order of an arpeggio: up, down, or up-then-down. */
export const ORDERS = ['up', 'down', 'updown']

export function arpeggio(numbers, order = 'up') {
  const base = [...new Set(numbers.map((n) => mod(n) + 1))]
  if (order === 'down') return [...base].reverse()
  if (order === 'updown') return [...base, ...base.slice(1, -1).reverse()]
  return base
}

/**
 * A cell: a list of indexes into the arpeggio, repeated until `length` notes are produced. A cell of [0, 2, 1] over
 * a Cmaj7 arpeggio (1 5 8 12) gives C, E, G, C, E, G … — the same rhythm, a moving line.
 */
export function cellLine(arpeggioNotes, cell, length = 8) {
  if (!Array.isArray(cell) || cell.length === 0 || arpeggioNotes.length === 0) return []
  return Array.from({ length: Math.max(0, Math.round(Number(length) || 0)) }, (_, i) => arpeggioNotes[cell[i % cell.length] % arpeggioNotes.length])
}

/** Move a pitch-class line into a register: octave 0 is the middle, -1 and +1 are an octave down and up. */
export function register(notes, octave = 0) {
  const shift = Math.round(Number(octave) || 0)
  return notes.map((note) => ({ note: mod(note) + 1, octave: shift }))
}

/** The semitone a registered note sounds at: (note - 1) + 12 * octave, 0 = C in the middle register. */
export function semitone(entry) {
  return (entry.note - 1) + 12 * (entry.octave ?? 0)
}

/** One line per chord of a progression: the arpeggio (or the scale) ordered, celled and registered. */
export function patternOver(progression, options = {}) {
  const { order = 'up', cell = null, octave = 0, scale = null, length = 8 } = options
  return progression.map((chord) => {
    const material = scale !== null ? scale : chord.numbers ?? chord
    const arp = arpeggio(material, order)
    const line = cell !== null ? cellLine(arp, cell, length) : arp
    return { chord: chord.numbers ?? chord, notes: register(line, octave) }
  })
}
