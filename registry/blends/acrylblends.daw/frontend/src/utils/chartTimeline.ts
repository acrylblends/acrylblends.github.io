/**
 * A lead-sheet chart (parsed by the harmony engine's chart reader: sections of bars, chords by their 1–12 numbers)
 * as the editor's timeline: sections in seconds and a chord pad's MIDI notes. A bar with no chords of its own (a `%`,
 * or an empty bar) plays the bar before it. Import-free, so a node test checks the arithmetic.
 */
import { BACKING_DRUM, BACKING_DRUM_CHANNEL, backingStyleById, barEvents, type BackingStyleId } from './backingStyles.ts'

export interface ChartChord {
  symbol: string
  /** Pitch-class numbers, 1 = C … 12 = B. */
  numbers: number[]
}

export interface ChartBarInput {
  text?: string
  repeat?: boolean
  chords?: ChartChord[]
}

export interface ChartInput {
  bars?: number
  sections?: { label?: string; bars?: ChartBarInput[] }[]
}

export interface ChartSectionPlan {
  name: string
  startSec: number
  endSec: number
}

export interface ChartNote {
  note: number
  startSec: number
  durationSec: number
  velocity: number
  channel: number
}

export interface ChartTimeline {
  sections: ChartSectionPlan[]
  /** The chord pad (block) or the comping's chord notes (a backing style). */
  notes: ChartNote[]
  /** A backing style's bass line and drums (empty for block chords). */
  bass: ChartNote[]
  drums: ChartNote[]
  bars: number
  barSec: number
  endSec: number
  /** How many chord slots were written into the chord pad. */
  chords: number
}

/** A chart longer than this is not one paste; the editor asks for a smaller one. */
export const CHART_MAX_BARS = 512

/** The chord pad's octave: 48 is C3, so the numbers 1–12 sit in the C3–B3 octave. */
const CHORD_BASE = 48

export function chartToTimeline(chart: ChartInput, bpm: number, beatsPerBar = 4, style: BackingStyleId = 'block'): ChartTimeline {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120
  const barSec = (60 / safeBpm) * beatsPerBar
  const backing = backingStyleById(style)
  const sections: ChartSectionPlan[] = []
  const notes: ChartNote[] = []
  const bass: ChartNote[] = []
  const drums: ChartNote[] = []
  let barIndex = 0
  let previous: ChartChord[] = []
  let chordsCount = 0
  for (const [sectionIndex, section] of (chart.sections ?? []).entries()) {
    const startBar = barIndex
    for (const bar of section.bars ?? []) {
      const own = (bar.chords ?? []).filter((chord) => (chord.numbers ?? []).length > 0)
      const chords = own.length > 0 ? own : previous
      if (chords.length > 0) {
        const barStartSec = barIndex * barSec
        if (backing.id === 'block') {
          // One bar split evenly between its chords; a `%` bar (repeat) was already filled by the parser, and an
          // empty one takes the bar before it here too.
          const slot = barSec / chords.length
          chords.forEach((chord, chordIndex) => {
            const start = barStartSec + chordIndex * slot
            for (const number of chord.numbers) {
              notes.push({ note: CHORD_BASE + pitchClass(number), startSec: start, durationSec: slot * 0.95, velocity: 70, channel: 1 })
            }
            chordsCount += 1
          })
        } else {
          // A backing style: the bar's first chord drives a comping rhythm, a bass line and drums (a fill every
          // fourth bar), as ACRYL Composer's rhythm section does.
          const chord = chords[0]!
          const events = barEvents(backing, barIndex)
          const beat = barSec / beatsPerBar
          for (const note of events.comp) {
            for (const number of chord.numbers) {
              notes.push({ note: CHORD_BASE + pitchClass(number), startSec: barStartSec + note.beat * beat, durationSec: Math.max(0.05, note.length * beat * 0.95), velocity: 70, channel: 1 })
            }
          }
          const root = chord.numbers[0] ?? 1
          for (const note of events.bass) {
            const pitch = Math.max(0, Math.min(127, 47 + root + (note.interval ?? 0)))
            bass.push({ note: pitch, startSec: barStartSec + note.beat * beat, durationSec: Math.max(0.05, note.length * beat * 0.95), velocity: 84, channel: 1 })
          }
          const drum = (note: number, beatPos: number, duration: number, velocity: number): void => {
            drums.push({ note, startSec: barStartSec + beatPos * beat, durationSec: duration, velocity, channel: BACKING_DRUM_CHANNEL })
          }
          for (const pos of events.kick) drum(BACKING_DRUM.kick, pos, 0.2, 92)
          for (const pos of events.snare) drum(BACKING_DRUM.snare, pos, 0.2, 84)
          for (const pos of events.hat) drum(BACKING_DRUM.hat, pos, 0.08, 64)
          chordsCount += 1
        }
        previous = chords
      }
      barIndex += 1
    }
    if (barIndex > startBar) {
      const name = (section.label ?? '').trim()
      sections.push({
        name: name || `Section ${sectionIndex + 1}`,
        startSec: startBar * barSec,
        endSec: barIndex * barSec,
      })
    }
  }
  return { sections, notes, bass, drums, bars: barIndex, barSec, endSec: barIndex * barSec, chords: chordsCount }
}

const pitchClass = (number: number): number => ((((number - 1) % 12) + 12) % 12)
