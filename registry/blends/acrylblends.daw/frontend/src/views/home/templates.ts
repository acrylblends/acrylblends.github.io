/**
 * Templates: a song that already plays.
 *
 * The home page's first action must work with nothing installed — no engine, no model, no account. A template is a
 * timeline project written here, with its notes, so opening it is the whole first lesson: press play and it sounds.
 *
 * Everything is in the studio's own terms: a key (1 = C … 12 = B), a mode, a tempo, and degrees of the scale.
 */

export interface TemplateNote {
  note: number
  startSec: number
  durationSec: number
  velocity: number
  channel: number
}

export type TemplateSound = 'piano' | 'synth'

export interface Template {
  id: string
  name: string
  /** One line under the name: what it is, not what it is made of. */
  tagline: string
  bpm: number
  bars: number
  key: string
  /** How the template sounds: the sampled Salamander piano, or the classic oscillator voices. */
  sound: TemplateSound
  build: () => Record<string, unknown>
}

const CHANNEL = {
  volume: 1, muted: false, solo: false, pan: 0,
  eq: { low: 0, mid: 0, high: 0 },
  comp: { threshold: -24, ratio: 1 },
  reverb: { mix: 0 },
  filter: { enabled: false, type: 'lowpass', frequency: 22000, resonance: 1 },
  distortion: { enabled: false, amount: 0.5, mix: 0 },
  chorus: { enabled: false, rate: 1.5, depth: 0.002, mix: 0 },
  bitcrusher: { enabled: false, bits: 8, mix: 0 },
  delay: { enabled: false, time: 0.3, feedback: 0.4, mix: 0 },
}

const MINOR = [0, 2, 3, 5, 7, 8, 10]

/** The chord on a degree, as MIDI notes around C4: the mode's thirds and fifths, plus the seventh. */
function chord(tonic: number, scale: readonly number[], degree: number): number[] {
  const root = (tonic - 1 + 12) % 12
  const steps = [0, 2, 4, 6]
  return steps.map((step) => {
    const index = degree - 1 + step
    return 12 * (5 + Math.floor(index / 7)) + root + scale[index % 7]
  })
}

interface Shape {
  tonic: number
  scale: readonly number[]
  progression: number[]
  padOctave: number
  bassOctave: number
  melody: number[]
}

/** The notes of a template: one clip per lane, laid out bar by bar. */
function arrange(bpm: number, bars: number, shape: Shape) {
  const barSec = (60 / bpm) * 4
  const pad: TemplateNote[] = []
  const bass: TemplateNote[] = []
  const melody: TemplateNote[] = []
  for (let bar = 0; bar < bars; bar += 1) {
    const degree = shape.progression[bar % shape.progression.length]
    const start = bar * barSec
    for (const note of chord(shape.tonic, shape.scale, degree)) {
      pad.push({ note: note + 12 * (shape.padOctave - 5), startSec: start, durationSec: barSec * 0.96, velocity: 72, channel: 1 })
    }
    const root = (shape.tonic - 1 + shape.scale[(degree - 1) % 7]) % 12
    const bassNote = 12 * shape.bassOctave + root
    bass.push({ note: bassNote, startSec: start, durationSec: barSec * 0.7, velocity: 84, channel: 1 })
    bass.push({ note: bassNote, startSec: start + barSec * 0.75, durationSec: barSec * 0.18, velocity: 66, channel: 1 })
    // A few chord tones as the tune, on the off-beats: enough to sound written, not generated.
    const tones = chord(shape.tonic, shape.scale, degree).slice(1)
    shape.melody.forEach((offset, i) => {
      if (bar % 2 === 1 && i % 2 === 1) return
      melody.push({
        note: tones[offset % tones.length] + 12,
        startSec: start + (i + 0.5) * (barSec / 4),
        durationSec: barSec * 0.18,
        velocity: 70,
        channel: 1,
      })
    })
  }
  return { barSec, pad, bass, melody }
}

const LANE_SOUND: Record<TemplateSound, { chords: 'piano' | 'triangle'; bass: 'piano' | 'sine'; melody: 'piano' | 'square' }> = {
  piano: { chords: 'piano', bass: 'piano', melody: 'piano' },
  synth: { chords: 'triangle', bass: 'sine', melody: 'square' },
}

function project(bpm: number, bars: number, shape: Shape, sound: TemplateSound = 'piano'): Record<string, unknown> {
  const { barSec, pad, bass, melody } = arrange(bpm, bars, shape)
  const seconds = barSec * bars
  const instruments = LANE_SOUND[sound]
  const lane = (name: string, instrument: 'piano' | 'triangle' | 'sine' | 'square', notes: TemplateNote[], colorId: string) => ({
    id: crypto.randomUUID(),
    name,
    colorId,
    settings: { ...CHANNEL },
    clips: [{
      id: crypto.randomUUID(),
      type: 'midi',
      sourceLabel: name,
      timelineStart: 0,
      trimStart: 0,
      trimEnd: seconds,
      fadeInDuration: 0,
      fadeOutDuration: 0,
      instrument,
      notes,
    }],
  })
  const { pan: _pan, muted: _muted, solo: _solo, ...master } = CHANNEL
  return {
    version: 1,
    lanes: [lane('Chords', instruments.chords, pad, 'purple'), lane('Bass', instruments.bass, bass, 'blue'), lane('Melody', instruments.melody, melody, 'emerald')],
    master,
    pxPerSecond: 40,
    bpm,
    snapEnabled: true,
    loopRegion: { start: 0, end: seconds, enabled: true },
    // Three parts, so the first thing a person opens already shows what a song is made of.
    sections: [
      { id: crypto.randomUUID(), name: 'Intro', startSec: 0, endSec: barSec * Math.max(1, Math.round(bars * 0.25)) },
      { id: crypto.randomUUID(), name: 'Verse', startSec: barSec * Math.max(1, Math.round(bars * 0.25)), endSec: barSec * Math.max(2, Math.round(bars * 0.625)) },
      { id: crypto.randomUUID(), name: 'Chorus', startSec: barSec * Math.max(2, Math.round(bars * 0.625)), endSec: seconds },
    ],
  }
}

interface Starter {
  id: string
  name: string
  tagline: string
  bpm: number
  bars: number
  key: string
  shape: Shape
}

/** The three starters, as music: the piano is the default sound, the classic synth take is its twin below. */
const STARTERS: readonly Starter[] = [
  {
    id: 'lofi',
    name: 'Lo-fi',
    tagline: 'A slow A-minor bed at the piano: chords, a lazy bass and a tune you can write over.',
    bpm: 78,
    bars: 8,
    key: 'A minor',
    shape: { tonic: 10, scale: MINOR, progression: [1, 6, 3, 7], padOctave: 4, bassOctave: 3, melody: [0, 1, 2, 1] },
  },
  {
    id: 'cinematic',
    name: 'Cinematic',
    tagline: 'D minor at the piano, long chords, a low pedal — the shape of a title theme.',
    bpm: 72,
    bars: 8,
    key: 'D minor',
    shape: { tonic: 3, scale: MINOR, progression: [1, 5, 6, 4], padOctave: 4, bassOctave: 2, melody: [0, 2, 1, 2] },
  },
  {
    id: 'club',
    name: 'Club',
    tagline: 'F minor at 124 on the piano: a driving bass and a chord stab you can build a drop on.',
    bpm: 124,
    bars: 8,
    key: 'F minor',
    shape: { tonic: 6, scale: MINOR, progression: [1, 1, 6, 7], padOctave: 4, bassOctave: 2, melody: [0, 1, 0, 2] },
  },
]

export const TEMPLATES: readonly Template[] = [
  // The starters: the sampled Salamander Grand Piano on every lane.
  ...STARTERS.map((starter) => ({
    id: starter.id,
    name: starter.name,
    tagline: starter.tagline,
    bpm: starter.bpm,
    bars: starter.bars,
    key: starter.key,
    sound: 'piano' as const,
    build: () => project(starter.bpm, starter.bars, starter.shape, 'piano'),
  })),
  // The classic synth versions of the same music, kept one click away.
  ...STARTERS.map((starter) => ({
    id: `${starter.id}-synth`,
    name: `${starter.name} · synth`,
    tagline: `The classic oscillator take of ${starter.name}: the same notes, the old synth voices.`,
    bpm: starter.bpm,
    bars: starter.bars,
    key: starter.key,
    sound: 'synth' as const,
    build: () => project(starter.bpm, starter.bars, starter.shape, 'synth'),
  })),
]
