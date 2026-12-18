/**
 * The hook lab, from ACRYL Composer: a lyric line's syllables become a rhythm, the rhythm becomes a melodic contour,
 * and the scale turns degrees into pitches. Deterministic from a seed, so a take can be recalled exactly.
 *
 * A hook note is `{ degree, start, duration }`: `degree` indexes the scale (0 = tonic), time is in beats of the
 * project's tempo. The primitives are import-free so a test and `daw_sketch` ask the same functions.
 */
export interface HookNote {
  /** Scale index, 0 = tonic (0..scaleSize-1). */
  degree: number
  /** Beats from the start of the phrase. */
  start: number
  duration: number
}

/** Count the syllables of a line: one per vowel group, at least one per word (final e is silent except -le, -ee). */
export function syllablesOf(line: string): number {
  const words = String(line ?? '').trim().split(/\s+/u).filter(Boolean)
  let total = 0
  for (const word of words) {
    let clean = word.toLowerCase().replace(/[^a-zà-ÿā-ž]/gu, '')
    if (clean.length > 3 && clean.endsWith('e') && !clean.endsWith('le') && !clean.endsWith('ee')) clean = clean.slice(0, -1)
    const groups = clean.match(/[aeiouyà-ÿā-ž]+/gu)
    total += Math.max(1, groups ? groups.length : 1)
  }
  return total
}

/** Rhythm skeletons, in beats from the start of a bar. */
export const HOOK_LAB_RHYTHMS: readonly { id: string; label: string; beats: readonly number[] }[] = [
  { id: 'straight', label: 'straight 8ths', beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] },
  { id: 'syncopated', label: 'syncopated', beats: [0, 0.75, 1.5, 2.25, 3, 3.5] },
  { id: 'dotted', label: 'dotted', beats: [0, 0.75, 1.5, 2.5, 3.25] },
  { id: 'quarters', label: 'quarters', beats: [0, 1, 2, 3] },
  { id: 'long-short', label: 'long-short', beats: [0, 1.5, 2, 3, 3.5] },
]

/** Contours: how the line moves, as a target degree at each point of the phrase (0–1 across the phrase). */
export const HOOK_LAB_CONTOURS: readonly { id: string; label: string; shape: (at: number) => number }[] = [
  { id: 'arch', label: 'arch', shape: (at) => Math.sin(Math.PI * at) },
  { id: 'rise', label: 'rising', shape: (at) => at },
  { id: 'fall', label: 'falling', shape: (at) => 1 - at },
  { id: 'wave', label: 'wave', shape: (at) => 0.5 + 0.5 * Math.sin(Math.PI * 4 * at) },
]

/** A small deterministic random: mulberry32. */
export function seededRandom(seed: number): () => number {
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
export function rhythmSlots(rhythm: { beats: readonly number[] }, bars: number, count: number, beatsPerBar = 4): { start: number; duration: number }[] {
  const slots: number[] = []
  for (let bar = 0; bar < bars; bar += 1) for (const beat of rhythm.beats) slots.push(bar * beatsPerBar + beat)
  const cut = slots.slice(0, Math.max(1, count))
  return cut.map((start, index) => ({
    start,
    duration: Math.max(0.12, (cut[index + 1] ?? bars * beatsPerBar) - start),
  }))
}

export interface LyricHookOptions {
  seed?: number
  count: number
  bars: number
  scaleSize?: number
  rhythm?: { id: string; beats: readonly number[] }
  contour?: { id: string; shape: (at: number) => number }
  /** The chord tones (scale degrees, 0-based) of a bar; [0, 2, 4, 6] when absent. */
  chordTonesForBar?: (bar: number) => readonly number[]
}

/**
 * Compose a hook from a lyric's syllable count: one note per syllable, on a rhythm skeleton, following a contour,
 * staying in the scale and leaning on the bar's chord tones at the strong beats (the Composer's makeHook).
 */
export function makeLyricHook({
  seed = 1,
  count,
  bars,
  scaleSize = 7,
  rhythm = HOOK_LAB_RHYTHMS[0]!,
  contour = HOOK_LAB_CONTOURS[0]!,
  chordTonesForBar,
}: LyricHookOptions): { notes: HookNote[]; rhythm: string; contour: string } {
  const random = seededRandom(seed)
  const slots = rhythmSlots(rhythm, bars, count)
  const top = Math.max(2, scaleSize - 1)
  const notes: HookNote[] = []
  let previous = 0
  for (let index = 0; index < slots.length; index += 1) {
    const slot = slots[index]!
    const at = slots.length === 1 ? 0 : index / (slots.length - 1)
    const target = Math.round(contour.shape(at) * top)
    const strong = Math.abs(slot.start % 1) < 0.01
    const bar = Math.floor(slot.start / 4)
    const chordTones = (chordTonesForBar ? chordTonesForBar(bar) : [0, 2, 4, 6]).filter((tone) => tone >= 0 && tone <= top)
    let degree: number
    if (index === 0) {
      degree = 0
    } else if (strong && chordTones.length > 0) {
      // Land on a chord tone near the contour's target (and do not leap more than a fourth from the last note).
      degree = chordTones.reduce((best, tone) => (Math.abs(tone - target) < Math.abs(best - target) ? tone : best), chordTones[0]!)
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

/** The four takes the hook lab offers on one lyric: a contour, a skeleton and a seed each (take 1..4). */
export const HOOK_TAKES: readonly { take: number; label: string; contour: string; rhythm: string; seed: number }[] = HOOK_LAB_CONTOURS.flatMap((contour, index) =>
  index < 4
    ? [{
      take: index + 1,
      label: `${contour.label} · ${HOOK_LAB_RHYTHMS[index % HOOK_LAB_RHYTHMS.length]!.label}`,
      contour: contour.id,
      rhythm: HOOK_LAB_RHYTHMS[index % HOOK_LAB_RHYTHMS.length]!.id,
      seed: 7 + index * 13,
    }]
    : [],
)

/** The degrees of a hook as MIDI notes on a scale ladder: the scale's notes from `octave`, tonic first. */
export function hookMidis(notes: readonly HookNote[], scaleOffsets: readonly number[], root: number, octave = 5): number[] {
  return notes.map((note) => {
    const index = ((note.degree % scaleOffsets.length) + scaleOffsets.length) % scaleOffsets.length
    const octaves = Math.floor(note.degree / scaleOffsets.length)
    return 12 * (octave + 1) + ((root - 1) % 12) + scaleOffsets[index]! + 12 * octaves
  })
}
