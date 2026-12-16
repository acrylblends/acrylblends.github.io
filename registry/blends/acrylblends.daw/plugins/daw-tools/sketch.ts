/**
 * A sketch: one sentence in, an arrangement out.
 *
 * The agent can already read the studio; this is the tool that writes something into it. No engine is involved, so
 * it works on a machine with no model installed: the chords come from the mode, the bass from the chord roots, the
 * melody from the chord tones, and all of it is a normal timeline project the editor opens and plays (MIDI clips with
 * a triangle, a sine and a square).
 *
 * Everything is in numbers, like the rest of the studio: 1 = C … 12 = B, sharps only. A degree is a step of the
 * scale (1 is the tonic), and a chord is written by its degrees, so `i–VI–III–VII` is `[1, 6, 3, 7]`.
 *
 * The scales and the chord symbols come from the harmony engine (`plugins/harmony/engine.ts`), the same one the
 * Theory drawer and `daw_harmony` use, so a sketch can be written in any scale the engine knows and its bars can be
 * named (Dm7, A#maj7). The hand-rolled major/minor tables below stay for the two common cases and the older tests.
 */
import { chordsOf, scaleById, scaleNumbers, type DiatonicChord } from '../harmony/engine.ts'

export interface SketchInput {
  /** What the sketch is for, in words: “dark 8-bar intro”, “bright chorus at 128”. */
  readonly brief?: string
  /** The tonic, 1 = C … 12 = B. Default 1 (C). */
  readonly root?: number
  readonly mode?: 'major' | 'minor'
  readonly bpm?: number
  /** How many bars, 4 to 32. Default 8. */
  readonly bars?: number
  /** A scale id from the harmony engine (`major:1` is Dorian, `major:4` Mixolydian). Defaults to the mode's scale. */
  readonly scale?: string
}

/** A note on a MIDI clip, in the shape the editor's player expects. */
export interface SketchNote {
  readonly note: number
  readonly startSec: number
  readonly durationSec: number
  readonly velocity: number
  readonly channel: number
}

export interface SketchLane {
  readonly id: string
  readonly name: string
  readonly colorId: string
  readonly instrument: 'triangle' | 'sine' | 'square' | 'sawtooth'
  readonly notes: readonly SketchNote[]
}

export interface Sketch {
  readonly name: string
  readonly root: number
  readonly mode: 'major' | 'minor'
  readonly bpm: number
  readonly bars: number
  /** The degrees, one per bar, cycling the progression. */
  readonly progression: readonly number[]
  /** `i–VI–III–VII`, as a person would say it. */
  readonly progressionLabel: string
  /** The engine's name of the scale the sketch is in. */
  readonly scale: { id: string; name: string }
  /** The chord symbol of each bar, from the harmony engine: `Dm7`, `A#maj7`, … */
  readonly chordNames: readonly string[]
  readonly lanes: readonly SketchLane[]
  readonly seconds: number
  /** The timeline project, ready for `POST /api/projects`. */
  readonly project: Record<string, unknown>
}

/** Semitones of a mode, from its tonic. */
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
} as const

/** The chords of a mode, one per bar: the tonic, then the two classic turns. */
const PROGRESSIONS = {
  major: [1, 5, 6, 4],
  minor: [1, 6, 3, 7],
} as const

/** The Roman numeral of a degree in a mode: upper case for a major chord, lower for a minor one. */
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const

/** What a mood changes: the mode, the tempo, and whether the sketch leans on the tonic. */
const MOODS: readonly { match: RegExp; mode: 'major' | 'minor'; bpm: number }[] = [
  { match: /\b(dark|moody|tense|noir|heavy)\b/iu, mode: 'minor', bpm: 84 },
  { match: /\b(sad|melancholy|somber|slow)\b/iu, mode: 'minor', bpm: 72 },
  { match: /\b(epic|cinematic|dramatic)\b/iu, mode: 'minor', bpm: 100 },
  { match: /\b(driving|energetic|fast|club|dance)\b/iu, mode: 'minor', bpm: 128 },
  { match: /\b(chill|lofi|lo-fi|calm|ambient|dreamy)\b/iu, mode: 'minor', bpm: 90 },
  { match: /\b(bright|happy|sunny|uplifting|pop)\b/iu, mode: 'major', bpm: 120 },
]

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value))

/** A chord on a degree of any scale the harmony engine knows, as MIDI notes around the given octave. */
export function chordNotesInScale(scaleId: string, root: number, degree: number, octave = 4, seventh = true): number[] {
  const engineScale = scaleById(scaleId)
  if (!engineScale || engineScale.intervals.length !== 7) return chordNotes(root, 'major', degree, octave, seventh)
  const numbers = scaleNumbers(root, scaleId) // pitch-class numbers 1..12, tonic first
  const ext = [...numbers, ...numbers.map((n) => n + 12)]
  const steps = seventh ? [0, 2, 4, 6] : [0, 2, 4]
  return steps.map((step) => {
    const index = degree - 1 + step
    // 60 is C4: MIDI = 12 * (octave + 1) + the pitch class; `ext` already adds the octave for a wrapped step.
    return 12 * (octave + 1) + (ext[index]! - 1)
  })
}

/** The chord on a degree, as MIDI notes around the fourth octave: a triad plus the seventh when asked. */
export function chordNotes(root: number, mode: 'major' | 'minor', degree: number, octave = 4, seventh = true): number[] {
  const scale = SCALES[mode]
  const steps = seventh ? [0, 2, 4, 6] : [0, 2, 4]
  // The tonic's pitch class: 1 = C = 0, 12 = B = 11.
  const pc = (root - 1) % 12
  return steps.map((step) => {
    const index = (degree - 1 + step) % 7
    const octaveShift = Math.floor((degree - 1 + step) / 7)
    // 60 is C4 in MIDI, so octave 4 is 12 * 5.
    return 12 * (octave + 1 + octaveShift) + pc + scale[index]!
  })
}

/** `i–VI–III–VII`: the degree numbers as the numerals of that mode. */
export function progressionLabel(mode: 'major' | 'minor', degrees: readonly number[]): string {
  const scale = SCALES[mode]
  return degrees
    .map((degree) => {
      // The third counted across the octave: in natural minor, VI is major even though its index wraps.
      const index = degree - 1
      const third = scale[(index + 2) % 7]! + (index + 2 >= 7 ? 12 : 0) - scale[index]!
      const numeral = ROMAN[index % 7]!
      return third === 4 ? numeral : numeral.toLowerCase()
    })
    .join('–')
}

/** The mode, tempo and progression a brief asks for; anything it does not name comes from the mood, else the defaults. */
export function readBrief(brief: string | undefined): { mode: 'major' | 'minor'; bpm: number } {
  const text = brief ?? ''
  for (const mood of MOODS) if (mood.match.test(text)) return { mode: mood.mode, bpm: mood.bpm }
  return { mode: 'minor', bpm: 100 }
}

/** The project name from a brief: the mode's own words, or the brief trimmed to a title. */
function nameOf(brief: string | undefined, mode: string, bars: number): string {
  const words = (brief ?? '').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/gu, ' ').trim()
  if (words === '') return `${mode === 'minor' ? 'Minor' : 'Major'} sketch, ${bars} bars`
  return words.length <= 60 ? words[0]!.toUpperCase() + words.slice(1) : `${words.slice(0, 57)}…`
}

/** A look at the sketch without building it, for the tool's description and its tests. */
export function sketch(input: SketchInput = {}): Sketch {
  const brief = input.brief
  const mood = readBrief(brief)
  const mode = input.mode ?? mood.mode
  const root = clamp(Math.round(input.root ?? 1), 1, 12)
  const bpm = clamp(Math.round(input.bpm ?? mood.bpm), 40, 240)
  const bars = clamp(Math.round(input.bars ?? 8), 2, 64)
  const barSec = (60 / bpm) * 4
  const seconds = barSec * bars

  const degrees = PROGRESSIONS[mode]
  // One chord per bar, the progression cycling; the last chord is the tonic, so the loop has a home.
  const perBar = Array.from({ length: bars }, (_, bar) => degrees[bar % degrees.length]!)
  const defaultScaleId = mode === 'major' ? 'major:0' : 'major:5'
  const engineScale = (input.scale ? scaleById(input.scale) : undefined) ?? scaleById(defaultScaleId)!
  const scaleId = engineScale.intervals.length === 7 ? engineScale.id : defaultScaleId
  const engineChords: DiatonicChord[] = chordsOf(root, scaleId, { sevenths: true })
  const engineTriads: DiatonicChord[] = chordsOf(root, scaleId, { sevenths: false })
  const label = scaleId === defaultScaleId
    ? progressionLabel(mode, degrees)
    : degrees.map((degree) => engineTriads[(degree - 1) % 7]?.roman ?? '?').join('–')
  const chordNames = perBar.map((degree) => engineChords[(degree - 1) % 7]?.symbol ?? '?')

  const chords: SketchNote[] = []
  const bass: SketchNote[] = []
  const melody: SketchNote[] = []
  perBar.forEach((degree, bar) => {
    const start = bar * barSec
    for (const note of chordNotesInScale(scaleId, root, degree, 4)) {
      // A touch of space before the next bar: a pad, not a wall.
      chords.push({ note, startSec: start, durationSec: barSec * 0.94, velocity: 74, channel: 1 })
    }
    const pc = (root - 1) % 12
    const scale = scaleId === defaultScaleId ? SCALES[mode] : scaleNumbers(root, scaleId).map((n) => n - 1)
    // The chord's root two octaves below the pad: 36 is C2.
    const bassNote = 36 + ((pc + scale[(degree - 1) % 7]!) % 12)
    bass.push({ note: bassNote, startSec: start, durationSec: barSec * 0.75, velocity: 82, channel: 1 })
    bass.push({ note: bassNote, startSec: start + barSec * 0.75, durationSec: barSec * 0.2, velocity: 64, channel: 1 })

    // The melody: the chord's third and fifth, a step at a time, on the off-beats.
    const tones = chordNotesInScale(scaleId, root, degree, 5, false).slice(1)
    const shape = [tones[0]!, tones[1]!, tones[0]! + 2, tones[1]! - 1]
    shape.forEach((note, index) => {
      melody.push({
        note,
        startSec: start + index * (barSec / 4),
        durationSec: barSec * 0.22,
        velocity: 68 + (index === 0 ? 10 : 0),
        channel: 1,
      })
    })
  })

  const lanes: SketchLane[] = [
    { id: 'chords', name: 'Chords', colorId: 'purple', instrument: 'triangle', notes: chords },
    { id: 'bass', name: 'Bass', colorId: 'blue', instrument: 'sine', notes: bass },
    { id: 'melody', name: 'Melody', colorId: 'emerald', instrument: 'square', notes: melody },
  ]

  const lane = (sketchLane: SketchLane) => ({
    id: `${sketchLane.id}-${crypto.randomUUID()}`,
    name: sketchLane.name,
    colorId: sketchLane.colorId,
    settings: { ...CHANNEL },
    clips: [
      {
        id: crypto.randomUUID(),
        type: 'midi' as const,
        sourceLabel: sketchLane.name,
        timelineStart: 0,
        trimStart: 0,
        trimEnd: seconds,
        fadeInDuration: 0,
        fadeOutDuration: 0,
        instrument: sketchLane.instrument,
        notes: sketchLane.notes,
      },
    ],
  })

  const { pan: _pan, muted: _muted, solo: _solo, ...master } = CHANNEL
  const project = {
    version: 1,
    lanes: lanes.map(lane),
    master,
    pxPerSecond: Math.max(12, Math.round(600 / seconds)),
    bpm,
    snapEnabled: true,
    loopRegion: { start: 0, end: seconds, enabled: true },
  }

  return {
    name: nameOf(brief, mode, bars),
    root,
    mode,
    bpm,
    bars,
    progression: perBar,
    progressionLabel: label,
    scale: { id: scaleId, name: engineScale.name },
    chordNames,
    lanes,
    seconds,
    project,
  }
}

/** One channel of the mixer, as the editor's project holds it. */
export const CHANNEL = {
  volume: 1,
  muted: false,
  solo: false,
  pan: 0,
  eq: { low: 0, mid: 0, high: 0 },
  comp: { threshold: -24, ratio: 1 },
  reverb: { mix: 0 },
  filter: { enabled: false, type: 'lowpass', frequency: 22000, resonance: 1 },
  distortion: { enabled: false, amount: 0.5, mix: 0 },
  chorus: { enabled: false, rate: 1.5, depth: 0.002, mix: 0 },
  bitcrusher: { enabled: false, bits: 8, mix: 0 },
  delay: { enabled: false, time: 0.3, feedback: 0.4, mix: 0 },
} as const
