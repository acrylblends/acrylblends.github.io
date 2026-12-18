/**
 * Rhythm-section patterns from ACRYL Composer: what the drums, the bass and the comping play in one bar of a style.
 * A style is data, so a new one is a few lines; `barEvents` gives a bar with a fill every fourth bar and
 * `sectionEvents` flattens a phrase. Beats are 0–3 inside a bar (4/4); lengths are in beats. Import-free.
 */
export type BackingStyleId = 'block' | 'pop' | 'ballad' | 'drive'

export interface BackingNote {
  beat: number
  length: number
  /** Bass: semitones above the chord root. */
  interval?: number
  /** Comping: the chord (true) or a single note. */
  chord?: boolean
}

export interface BackingStyle {
  id: BackingStyleId
  label: string
  kick: number[]
  snare: number[]
  hat: number[]
  bass: BackingNote[]
  comp: BackingNote[]
}

/** The styles offered. Each is a bar: drums, a bass line and comping, with a fill every fourth bar. */
export const BACKING_STYLES: readonly BackingStyle[] = [
  {
    id: 'block',
    label: 'block chords',
    kick: [],
    snare: [],
    hat: [],
    bass: [],
    comp: [{ beat: 0, length: 3.6, chord: true }],
  },
  {
    id: 'pop',
    label: 'pop',
    kick: [0, 2],
    snare: [1, 3],
    hat: [0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    bass: [
      { beat: 0, interval: 0, length: 1.5 },
      { beat: 2, interval: 7, length: 1.5 },
    ],
    comp: [
      { beat: 0, length: 1.4, chord: true },
      { beat: 1.5, length: 0.4, chord: true },
      { beat: 2.5, length: 0.4, chord: true },
    ],
  },
  {
    id: 'ballad',
    label: 'ballad',
    kick: [0],
    snare: [2],
    hat: [0, 1, 2, 3],
    bass: [{ beat: 0, interval: 0, length: 3.6 }],
    comp: [
      { beat: 0, length: 1.9, chord: true },
      { beat: 2, length: 1.7, chord: true },
    ],
  },
  {
    id: 'drive',
    label: 'drive',
    kick: [0, 1.5, 2, 3.5],
    snare: [1, 3],
    hat: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
    bass: [
      { beat: 0, interval: 0, length: 0.4 },
      { beat: 0.5, interval: 0, length: 0.4 },
      { beat: 1, interval: 0, length: 0.4 },
      { beat: 2, interval: 7, length: 0.4 },
      { beat: 2.5, interval: 7, length: 0.4 },
      { beat: 3, interval: 12, length: 0.4 },
    ],
    comp: [
      { beat: 0, length: 0.4, chord: true },
      { beat: 1, length: 0.4, chord: true },
      { beat: 2, length: 0.4, chord: true },
      { beat: 3, length: 0.4, chord: true },
    ],
  },
]

/** A style by id, or the block-chords style for an unknown id. */
export function backingStyleById(id: string | undefined): BackingStyle {
  return BACKING_STYLES.find((style) => style.id === id) ?? BACKING_STYLES[0]!
}

/** The events of one bar: the straight pattern, or the same with a fill on the last bar of every four. */
export function barEvents(style: BackingStyle, bar = 0): { kick: number[]; snare: number[]; hat: number[]; bass: BackingNote[]; comp: BackingNote[] } {
  const fill = bar % 4 === 3
  return {
    kick: [...style.kick, ...(fill ? [3.5] : [])],
    snare: [...style.snare, ...(fill ? [3.75] : [])],
    hat: [...style.hat],
    bass: style.bass.map((note) => ({ ...note })),
    comp: style.comp.map((note) => ({ ...note })),
  }
}

export interface BackingEvent {
  role: 'kick' | 'snare' | 'hat' | 'bass' | 'comp'
  bar: number
  beat: number
  length?: number
  interval?: number
  chord?: boolean
}

/** Every bar of a progression, flattened: one list of events with their role, bar and beat. */
export function sectionEvents(style: BackingStyle, bars: number): BackingEvent[] {
  const out: BackingEvent[] = []
  for (let bar = 0; bar < bars; bar += 1) {
    const events = barEvents(style, bar)
    for (const beat of events.kick) out.push({ role: 'kick', bar, beat })
    for (const beat of events.snare) out.push({ role: 'snare', bar, beat })
    for (const beat of events.hat) out.push({ role: 'hat', bar, beat })
    for (const note of events.bass) out.push({ role: 'bass', bar, beat: note.beat, length: note.length, interval: note.interval })
    for (const note of events.comp) out.push({ role: 'comp', bar, beat: note.beat, length: note.length, chord: note.chord === true })
  }
  return out
}

/** Drum notes of a General MIDI kit: kick, snare, closed hat. */
export const BACKING_DRUM = { kick: 36, snare: 38, hat: 42 } as const

/** The MIDI channel of the kit (General MIDI drums are channel 10, 1-based). */
export const BACKING_DRUM_CHANNEL = 10
