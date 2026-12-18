/* The hook lab: a lyric line's syllables become a rhythm, the rhythm becomes a melodic contour, and the key turns
 * degrees into numbers. Everything is deterministic from a seed, so a hook you like can be recalled exactly.
 *
 * A hook note is `{ degree, start, duration }`: `degree` indexes the scale (0 = tonic), time is in beats.
 */

/** Count the syllables of a line: one per vowel group, at least one per word. */
export function syllables(line) {
  const words = String(line).trim().split(/\s+/).filter(Boolean)
  let total = 0
  for (const word of words) {
    let clean = word.toLowerCase().replace(/[^a-zà-ÿā-ž]/g, '')
    // A final e is usually silent (give, make), except in -le and -ee words (little, see).
    if (clean.length > 3 && clean.endsWith('e') && !clean.endsWith('le') && !clean.endsWith('ee')) clean = clean.slice(0, -1)
    const groups = clean.match(/[aeiouyà-ÿā-ž]+/g)
    total += Math.max(1, groups ? groups.length : 1)
  }
  return total
}

/** Rhythm skeletons, in beats from the start of a bar. */
export const RHYTHMS = [
  { id: 'straight', label: 'straight 8ths', beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] },
  { id: 'syncopated', label: 'syncopated', beats: [0, 0.75, 1.5, 2.25, 3, 3.5] },
  { id: 'dotted', label: 'dotted', beats: [0, 0.75, 1.5, 2.5, 3.25] },
  { id: 'quarters', label: 'quarters', beats: [0, 1, 2, 3] },
  { id: 'long-short', label: 'long–short', beats: [0, 1.5, 2, 3, 3.5] },
]

/** Contours: how the line moves, as a target degree at each point of the phrase (0–1 across the phrase). */
export const CONTOURS = [
  { id: 'arch', label: 'arch', shape: (at) => Math.sin(Math.PI * at) },
  { id: 'rise', label: 'rising', shape: (at) => at },
  { id: 'fall', label: 'falling', shape: (at) => 1 - at },
  { id: 'wave', label: 'wave', shape: (at) => 0.5 + 0.5 * Math.sin(Math.PI * 4 * at) },
]

/** A small deterministic random: mulberry32. */
export function randomFrom(seed) {
  let state = (Number(seed) || 1) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The rhythm slots for a phrase: the skeleton repeated bar by bar, cut to `count` notes. */
export function rhythmSlots(rhythm, bars, count, beatsPerBar = 4) {
  const slots = []
  for (let bar = 0; bar < bars; bar++) {
    for (const beat of rhythm.beats) slots.push(bar * beatsPerBar + beat)
  }
  const cut = slots.slice(0, Math.max(1, count))
  return cut.map((start, index) => ({
    start,
    duration: Math.max(0.12, (cut[index + 1] ?? bars * beatsPerBar) - start),
  }))
}

/**
 * Compose a hook: one note per syllable, on a rhythm skeleton, following a contour, staying in the scale and
 * leaning on chord tones at the strong beats.
 */
export function makeHook({ seed = 1, count = 6, bars = 2, scaleSize = 7, rhythm = RHYTHMS[0], contour = CONTOURS[0], chordTones = [0, 2, 4, 6] } = {}) {
  const random = randomFrom(seed)
  const slots = rhythmSlots(rhythm, bars, count)
  const top = Math.max(2, scaleSize - 1)
  const notes = []
  let previous = 0
  for (let index = 0; index < slots.length; index++) {
    const slot = slots[index]
    const at = slots.length === 1 ? 0 : index / (slots.length - 1)
    const target = Math.round(contour.shape(at) * top)
    const strong = Math.abs(slot.start % 1) < 0.01
    let degree
    if (index === 0) {
      degree = 0
    } else if (strong && chordTones.length > 0) {
      // Land on a chord tone near the contour's target.
      const candidates = chordTones.map((tone) => Math.min(top, Math.abs(tone - target))).length
      void candidates
      degree = chordTones.reduce((best, tone) => (Math.abs(tone - target) < Math.abs(best - target) ? tone : best), chordTones[0])
      if (Math.abs(degree - previous) > 3) degree = Math.max(0, Math.min(top, previous + Math.sign(degree - previous) * 3))
    } else {
      const step = random() < 0.62 ? 1 : 2
      const direction = target >= previous ? 1 : -1
      degree = previous + direction * step
      if (random() < 0.2) degree = previous
    }
    degree = Math.max(0, Math.min(top, degree))
    notes.push({ degree, start: slot.start, duration: slot.duration })
    previous = degree
  }
  return { notes, rhythm: rhythm.id, contour: contour.id }
}

/** The degrees of a hook as MIDI notes on a scale, an octave above middle C. */
export function toMidi(notes, scaleNumbers, octave = 12) {
  return notes.map((note) => ({
    midi: 59 + (scaleNumbers[note.degree] ?? scaleNumbers[0]) + octave,
    time: note.start * 0.5,
    duration: Math.max(0.08, note.duration * 0.5),
  }))
}

/** Three takes on the same lyric, for the page to offer. */
export function variations({ count = 6, bars = 2, scaleSize = 7 } = {}) {
  return CONTOURS.map((contour, index) => ({
    ...makeHook({ seed: 7 + index * 13, count, bars, scaleSize, contour, rhythm: RHYTHMS[index % RHYTHMS.length] }),
    label: `${contour.label} · ${RHYTHMS[index % RHYTHMS.length].label}`,
  }))
}

/**
 * Groove-locked hooks: the notes fall only on the onsets of a rhythm pattern — the Euclid grid, a clave — and follow
 * the same contours and seeded determinism as the Hook lab. A rest is a rest: no note, no fill.
 */
export function hooksOnGroove(pattern, { seed = 1, count = 4, scaleSize = 7, contours = CONTOURS, chordTones = [0, 2, 4, 6] } = {}) {
  const random = randomFrom(seed)
  const onsets = pattern.map((value, index) => (value ? index : -1)).filter((index) => index >= 0)
  if (onsets.length === 0) return []
  const top = Math.max(2, scaleSize - 1)
  return contours.slice(0, Math.max(1, Number(count) || 4)).map((contour) => {
    const notes = []
    let previous = 0
    onsets.forEach((onset, index) => {
      const at = onsets.length === 1 ? 0 : index / (onsets.length - 1)
      const target = Math.round(contour.shape(at) * top)
      const strong = onset % 4 === 0
      let degree
      if (index === 0) degree = 0
      else if (strong && chordTones.length > 0) {
        degree = chordTones.reduce((best, tone) => (Math.abs(tone - target) < Math.abs(best - target) ? tone : best), chordTones[0])
      } else {
        degree = previous + (target >= previous ? 1 : -1) * (random() < 0.62 ? 1 : 2)
      }
      degree = Math.max(0, Math.min(top, degree))
      const next = onsets[index + 1] ?? pattern.length
      notes.push({ degree, onset, steps: next - onset })
      previous = degree
    })
    return { label: `${contour.label} · groove`, notes, pattern }
  })
}
