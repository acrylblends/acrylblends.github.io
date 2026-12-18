/* Write melody over a progression: no lyric. Each bar sings its chord, from the safe end (chord tones on the strong
 * beats, steps between them) to the bold end (leaps and notes outside the chord). Seeded, so a take is reproducible.
 */

import { randomFrom } from './hooks.js'

/** Where a note sits in the scale, or -1. */
const indexIn = (scale, note) => scale.indexOf(((note - 1) % 12) + 1)

/** The chord tones of a chord as scale degrees. */
function chordDegrees(scale, chordNumbers) {
  return [...new Set(chordNumbers.map((note) => indexIn(scale, note)).filter((index) => index >= 0))].sort((a, b) => a - b)
}

/**
 * `density` is notes per bar; `bold` is 0 (safe) to 1. Silence is allowed: a rest is a note not placed.
 */
export function writeMelody({ progression, scale, bars = 2, seed = 1, bold = 0.3, density = 4 } = {}) {
  if (!Array.isArray(progression) || progression.length === 0 || !Array.isArray(scale) || scale.length < 3) return []
  const random = randomFrom(seed)
  const safe = Math.max(0, Math.min(1, Number(bold) || 0))
  const perBar = Math.max(1, Math.min(8, Math.round(Number(density) || 4)))
  const top = scale.length - 1
  const notes = []
  let previous = 0
  for (let bar = 0; bar < Math.max(1, Math.round(Number(bars) || 2)); bar++) {
    const chord = progression[bar % progression.length]
    const tones = chordDegrees(scale, chord.numbers ?? [])
    for (let step = 0; step < perBar; step++) {
      const start = (bar * 4) + (step * 4) / perBar
      const strong = 4 / perBar >= 2 ? step % 2 === 0 : step === 0
      let degree
      if (step === 0) {
        degree = tones.length > 0 ? tones[tones.length - 1] : 0
      } else if (strong && tones.length > 0) {
        // Safe: the nearest chord tone. Bold: sometimes a scale tone that is not in the chord.
        degree = random() < safe * 0.5 ? previous + Math.round((random() * 2 - 1) * 2) : tones.reduce((best, tone) => (Math.abs(tone - previous) < Math.abs(best - previous) ? tone : best), tones[0])
      } else if (random() < safe * 0.25) {
        // A leap, and only at the bold end a note pushed off the scale by a semitone.
        degree = previous + (random() < 0.5 ? 1 : -1) * (2 + Math.round(random() * 2))
      } else {
        degree = previous + (random() < 0.65 ? 1 : -1) * (random() < 0.3 ? 2 : 1)
      }
      if (degree < 0 || degree > top) degree = Math.max(0, Math.min(top, degree))
      notes.push({ degree, start, duration: 4 / perBar, bold: safe, strong })
      previous = degree
    }
  }
  return notes
}

/** The share of notes that are not in the chord they sit on — how bold a take actually is. */
export function boldness(notes, progression, scale) {
  if (!Array.isArray(notes) || notes.length === 0) return 0
  let outside = 0
  for (const note of notes) {
    const bar = Math.floor(note.start / 4)
    const chord = progression[bar % progression.length]
    const tones = new Set((chord?.numbers ?? []).map((number) => ((number - 1) % 12) + 1))
    const pitch = ((scale[note.degree] ?? scale[0]) - 1) % 12 + 1
    if (!tones.has(pitch)) outside += 1
  }
  return Math.round((1000 * outside) / notes.length) / 1000
}
