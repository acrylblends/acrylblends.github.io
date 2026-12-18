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
 *
 * With `hook: true` the melody lane becomes a Hook: a monophonic lead locked to one rhythm cell, built from one-bar
 * motifs that repeat and vary (A A A B, A B A B, A A B B, A B C D, A A A A) and follow a contour across each 4-bar
 * phrase (rising, falling, arch, wave, flat). Deterministic: the same input writes the same notes every time, with
 * no engine and no model. The chord bed and the bass stay underneath it in the same project format.
 */
import { chordsOf, scaleById, scaleNumbers, type DiatonicChord } from '../harmony/engine.ts'
import { HOOK_LAB_CONTOURS, HOOK_LAB_RHYTHMS, HOOK_TAKES, hookMidis, makeLyricHook, syllablesOf } from './hooks.ts'
import { BACKING_DRUM, BACKING_DRUM_CHANNEL, backingStyleById, barEvents, type BackingStyleId } from '../../frontend/src/utils/backingStyles.ts'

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
  /** Write a monophonic hook (rhythm-locked motifs, repeated and varied) in place of the generic melody. */
  readonly hook?: boolean
  /** The hook's shape across each 4-bar phrase. Default `arch`. */
  readonly contour?: HookContour
  /** How the one-bar motifs repeat or vary across each 4-bar phrase. Default `aaab`. */
  readonly motif?: HookMotif
  /** The one-bar rhythm cell every bar locks to. Default `syncopated`. */
  readonly rhythm?: HookRhythm
  /** A lyric line for the Hook lab: its syllables become the hook's rhythm, one note each, following the contour. */
  readonly lyric?: string
  /** The hook lab's seed (default 1); the same seed, lyric and take write the same notes. */
  readonly seed?: number
  /** Which hook lab take (1–4) to use: each is a contour, a rhythm skeleton and a seed. */
  readonly take?: number
  /** The rhythm section's style: block chords (the plain pad, the default), pop, ballad or drive (drums, bass, comping). */
  readonly style?: BackingStyleId
}

/** The shape of the hook across a 4-bar phrase. */
export const HOOK_CONTOURS = ['rising', 'falling', 'arch', 'wave', 'flat'] as const
export type HookContour = (typeof HOOK_CONTOURS)[number]
/** How the one-bar motifs repeat or vary across a 4-bar phrase: A A A B, A B A B, … */
export const HOOK_MOTIFS = ['aaaa', 'aaab', 'abab', 'aabb', 'abcd'] as const
export type HookMotif = (typeof HOOK_MOTIFS)[number]
/** The one-bar rhythm cell a hook locks to. */
export const HOOK_RHYTHMS = ['straight', 'syncopated', 'dotted', 'quarters', 'long-short'] as const
export type HookRhythm = (typeof HOOK_RHYTHMS)[number]
/** Each cell's note onsets in beats of a 4/4 bar; every bar of the hook uses the same cell. */
export const HOOK_RHYTHM_CELLS: Record<HookRhythm, readonly number[]> = {
  straight: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
  syncopated: [0, 0.5, 1.5, 2, 2.5, 3.5],
  dotted: [0, 0.75, 1.5, 2, 2.75, 3.5],
  quarters: [0, 1, 2, 3],
  'long-short': [0, 1.5, 2, 3, 3.5],
}
/** The Hook lab's own contours (from the Composer): a lyric's notes follow these, not the motif's register path. */
const LYRIC_CONTOUR: Record<HookContour, { id: string; shape: (at: number) => number }> = {
  rising: HOOK_LAB_CONTOURS.find((c) => c.id === 'rise')!,
  falling: HOOK_LAB_CONTOURS.find((c) => c.id === 'fall')!,
  arch: HOOK_LAB_CONTOURS.find((c) => c.id === 'arch')!,
  wave: HOOK_LAB_CONTOURS.find((c) => c.id === 'wave')!,
  flat: { id: 'flat', shape: () => 0.4 },
}
const LYRIC_TAKE_CONTOUR: Record<string, HookContour> = { arch: 'arch', rise: 'rising', fall: 'falling', wave: 'wave' }
/** How a contour maps a 4-bar phrase's position (0..1 across the phrase's bars) to a 0..1 register. */
const CONTOUR_SHAPES: Record<HookContour, (t: number) => number> = {
  rising: (t) => t,
  falling: (t) => 1 - t,
  arch: (t) => 1 - Math.abs(2 * t - 1),
  wave: (t) => 0.5 + 0.5 * Math.sin(2 * Math.PI * 1.5 * t - Math.PI / 2),
  flat: () => 0.4,
}
/** The in-bar shape of motif A: the offset from the bar's register, in chord-tone steps, per note of the rhythm. */
const MOTIF_SHAPE = [0, 1, 2, 1] as const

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
  /** Whether the melody lane is a hook (monophonic, rhythm-locked, motif-built). */
  readonly hook: boolean
  /** The hook's contour across each 4-bar phrase (only with `hook: true`). */
  readonly contour?: HookContour
  /** The motif plan across each 4-bar phrase (only with `hook: true`). */
  readonly motif?: HookMotif
  /** The rhythm cell the hook locks to (only with `hook: true`). */
  readonly rhythm?: HookRhythm
  /** The motif letter of every bar, e.g. `A A A B A A A B` (only with `hook: true`). */
  readonly motifPlan?: readonly string[]
  /** The lyric line the Hook lab wrote the rhythm from (only with `lyric`). */
  readonly lyric?: string
  /** The syllable count of the lyric (only with `lyric`). */
  readonly syllables?: number
  /** The Hook lab take used (1–4) and how many there are (only with `lyric` and `take`). */
  readonly take?: number
  readonly takes?: number
  /** The seed the Hook lab used (only with `lyric`). */
  readonly seed?: number
  /** The rhythm section's style (only when it is not the plain block-chords pad). */
  readonly style?: BackingStyleId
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
function nameOf(brief: string | undefined, mode: string, bars: number, hook = false): string {
  const words = (brief ?? '').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/gu, ' ').trim()
  if (words === '') return `${mode === 'minor' ? 'Minor' : 'Major'} ${hook ? 'hook' : 'sketch'}, ${bars} bars`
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

  const hookMode = input.hook === true
  const lyric = hookMode && typeof input.lyric === 'string' && input.lyric.trim() !== '' ? input.lyric.trim() : ''
  const lyricMode = lyric !== ''
  const takeChoice = Math.max(0, Math.min(HOOK_TAKES.length, Math.round(Number(input.take ?? 0) || 0)))
  const takeInfo = lyricMode && takeChoice > 0 ? HOOK_TAKES[takeChoice - 1] : undefined
  let contour: HookContour = HOOK_CONTOURS.includes(input.contour as HookContour) ? (input.contour as HookContour) : 'arch'
  const motif: HookMotif = HOOK_MOTIFS.includes(input.motif as HookMotif) ? (input.motif as HookMotif) : 'aaab'
  let rhythm: HookRhythm = HOOK_RHYTHMS.includes(input.rhythm as HookRhythm) ? (input.rhythm as HookRhythm) : lyric ? 'straight' : 'syncopated'
  if (takeInfo) {
    contour = LYRIC_TAKE_CONTOUR[takeInfo.contour] ?? contour
    rhythm = HOOK_RHYTHMS.includes(takeInfo.rhythm as HookRhythm) ? (takeInfo.rhythm as HookRhythm) : rhythm
  }
  const seed = takeInfo ? takeInfo.seed : Math.round(Number.isFinite(input.seed) ? Number(input.seed) : 1)
  const motifLetters = Array.from({ length: bars }, (_, bar) => motif[bar % 4]!.toUpperCase())
  const beatSec = 60 / bpm
  const backing = backingStyleById(input.style)

  const chords: SketchNote[] = []
  const bass: SketchNote[] = []
  const drums: SketchNote[] = []
  const melody: SketchNote[] = []
  perBar.forEach((degree, bar) => {
    const start = bar * barSec
    const pc = (root - 1) % 12
    const scale = scaleId === defaultScaleId ? SCALES[mode] : scaleNumbers(root, scaleId).map((n) => n - 1)
    // The chord's root two octaves below the pad: 36 is C2.
    const bassNote = 36 + ((pc + scale[(degree - 1) % 7]!) % 12)
    if (backing.id === 'block') {
      for (const note of chordNotesInScale(scaleId, root, degree, 4)) {
        // A touch of space before the next bar: a pad, not a wall.
        chords.push({ note, startSec: start, durationSec: barSec * 0.94, velocity: 74, channel: 1 })
      }
      bass.push({ note: bassNote, startSec: start, durationSec: barSec * 0.75, velocity: 82, channel: 1 })
      bass.push({ note: bassNote, startSec: start + barSec * 0.75, durationSec: barSec * 0.2, velocity: 64, channel: 1 })
    } else {
      // The rhythm section: the style's bar, with a fill on the last bar of every four.
      const events = barEvents(backing, bar)
      for (const beat of events.kick) drums.push({ note: BACKING_DRUM.kick, startSec: start + beat * beatSec, durationSec: 0.2, velocity: 92, channel: BACKING_DRUM_CHANNEL })
      for (const beat of events.snare) drums.push({ note: BACKING_DRUM.snare, startSec: start + beat * beatSec, durationSec: 0.2, velocity: 84, channel: BACKING_DRUM_CHANNEL })
      for (const beat of events.hat) drums.push({ note: BACKING_DRUM.hat, startSec: start + beat * beatSec, durationSec: 0.08, velocity: 64, channel: BACKING_DRUM_CHANNEL })
      const chordTones = chordNotesInScale(scaleId, root, degree, 4)
      for (const note of events.comp) {
        for (const pitch of chordTones) {
          chords.push({ note: pitch, startSec: start + note.beat * beatSec, durationSec: Math.max(0.05, note.length * beatSec * 0.95), velocity: 70, channel: 1 })
        }
      }
      for (const note of events.bass) {
        bass.push({ note: bassNote + (note.interval ?? 0), startSec: start + note.beat * beatSec, durationSec: Math.max(0.05, note.length * beatSec * 0.95), velocity: 84, channel: 1 })
      }
    }

    if (hookMode) {
      if (lyricMode) return // a lyric hook is one phrase, built after the bar loop
      // The hook: one bar's chord tones as a ladder, a register that follows the contour across the 4-bar phrase,
      // and the motif letter's shape for the bar. Every bar uses the same rhythm cell; the motif repeats or varies
      // by the letter, so A A A B is three statements of one shape and a changed fourth.
      const ladder = chordNotesInScale(scaleId, root, degree, 5, true)
      const cell = HOOK_RHYTHM_CELLS[rhythm]
      const phrasePosition = ((bar % 4) + 0.5) / 4
      const register = Math.round(CONTOUR_SHAPES[contour](phrasePosition) * (ladder.length - 1))
      const letter = motifLetters[bar]!
      const baseShape = Array.from({ length: cell.length }, (_, index) => MOTIF_SHAPE[index % MOTIF_SHAPE.length]!)
      const shape = baseShape.map((base, index) => {
        if (letter === 'B') return base + 1
        if (letter === 'C') return baseShape[cell.length - 1 - index]!
        if (letter === 'D') return index === cell.length - 1 ? 0 : -base
        return base
      })
      cell.forEach((onsetBeats, index) => {
        const next = cell[index + 1] ?? 4
        const durationBeats = Math.min(0.5, (next - onsetBeats) * 0.9)
        const step = clamp(register + shape[index]!, 0, ladder.length - 1)
        melody.push({
          note: ladder[step]!,
          startSec: start + onsetBeats * beatSec,
          durationSec: durationBeats * beatSec,
          velocity: onsetBeats % 1 === 0 ? 76 : 66,
          channel: 1,
        })
      })
      return
    }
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

  if (lyricMode) {
    // The Hook lab: one note per syllable, on the skeleton, following the contour across the phrase, leaning on
    // each bar's chord tones at the strong beats; deterministic from the seed.
    const scaleNumbersArr = scaleNumbers(root, scaleId)
    const offsets = scaleNumbersArr.map((n) => (((n - root) % 12) + 12) % 12)
    const labRhythm = HOOK_LAB_RHYTHMS.find((r) => r.id === rhythm) ?? HOOK_LAB_RHYTHMS[0]!
    const lab = makeLyricHook({
      seed,
      count: syllablesOf(lyric),
      bars,
      scaleSize: 7,
      rhythm: labRhythm,
      contour: LYRIC_CONTOUR[contour],
      chordTonesForBar: (bar) => {
        const d = perBar[bar] ?? 1
        return [0, 1, 2, 3].map((i) => (d - 1 + i * 2) % 7)
      },
    })
    const midis = hookMidis(lab.notes, offsets, root, 5)
    lab.notes.forEach((note, index) => {
      const strong = Math.abs(note.start % 1) < 0.01
      melody.push({
        note: midis[index]!,
        startSec: note.start * beatSec,
        durationSec: Math.max(0.08, note.duration * beatSec * 0.92),
        velocity: strong ? 76 : 66,
        channel: 1,
      })
    })
  }

  const lanes: SketchLane[] = [
    { id: 'chords', name: 'Chords', colorId: 'purple', instrument: 'triangle', notes: chords },
    { id: 'bass', name: 'Bass', colorId: 'blue', instrument: 'sine', notes: bass },
    ...(backing.id !== 'block' ? [{ id: 'drums', name: 'Drums', colorId: 'yellow', instrument: 'triangle' as const, notes: drums }] : []),
    { id: hookMode ? 'hook' : 'melody', name: hookMode ? 'Hook' : 'Melody', colorId: 'emerald', instrument: 'square', notes: melody },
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
    name: nameOf(brief, mode, bars, hookMode),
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
    hook: hookMode,
    ...(hookMode ? { contour, motif, rhythm, ...(lyricMode ? {} : { motifPlan: motifLetters }) } : {}),
    ...(lyricMode ? { lyric, syllables: syllablesOf(lyric), takes: HOOK_TAKES.length, ...(takeInfo ? { take: takeInfo.take } : {}), seed } : {}),
    ...(backing.id !== 'block' ? { style: backing.id } : {}),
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
