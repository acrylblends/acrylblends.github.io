/**
 * The Harmony workspace's score: the notes a progression makes — a chord pad per bar, an optional bass line
 * (the backing style's own when one is chosen, else root and fifth), and the style's drum kit on channel 10.
 * Pure (it only uses the backing styles' arithmetic), so a test and the page build the same notes.
 */
import { BACKING_DRUM, BACKING_DRUM_CHANNEL, backingStyleById, barEvents } from './backingStyles.ts'

export interface ScoreChord {
  /** The chord's pitch-class numbers (1–12), root first. */
  numbers: number[]
  /** A voicing's semitone offsets above its bass (a chord inversion); absent for root position. */
  voicing?: number[]
  /** The lowest note's pitch class when the chord is voiced from an inversion (default: the chord's root). */
  bass?: number
}

export interface ScoreOptions {
  bpm: number
  addBass: boolean
  /** '' = no style (no drums; the bass is the simple root/fifth line). */
  style: string
}

export interface MidiNoteOut {
  note: number
  startSec: number
  durationSec: number
  velocity: number
  channel: number
}

export interface ScoreTrack {
  name: string
  instrument: 'triangle' | 'sawtooth' | 'sine' | 'square' | 'piano'
  channel: number
  notes: MidiNoteOut[]
}

const safeBpm = (bpm: number): number => (Number.isFinite(bpm) && bpm > 0 ? bpm : 120)
const pcOf = (number: number): number => ((Math.round(number) - 1) % 12 + 12) % 12

/** The chord's numbers as MIDI notes around middle C (1 → 60). */
export function chordMidis(numbers: readonly number[]): number[] {
  return numbers.map((n) => 60 + pcOf(n))
}

/** The chord's notes as MIDI: its inversion from the bass up when it has a voicing, else its numbers around C4. */
export function voicedMidis(chord: ScoreChord): number[] {
  if (chord.voicing !== undefined && chord.voicing.length > 0) {
    const base = 60 + pcOf(chord.bass ?? chord.numbers[0] ?? 1)
    return chord.voicing.map((offset) => base + offset)
  }
  return chordMidis(chord.numbers)
}

function chordPadNotes(chords: readonly ScoreChord[], bpm: number): MidiNoteOut[] {
  const barSec = (60 / safeBpm(bpm)) * 4
  const notes: MidiNoteOut[] = []
  chords.forEach((chord, index) => {
    for (const note of voicedMidis(chord)) {
      notes.push({ note, startSec: index * barSec, durationSec: barSec * 0.92, velocity: 80, channel: 1 })
    }
  })
  return notes
}

/** The bass line: the chosen style's bass events (intervals above the chord root), else root on 1 and fifth on 3. */
function bassNotes(chords: readonly ScoreChord[], bpm: number, styleId: string): MidiNoteOut[] {
  const beatSec = 60 / safeBpm(bpm)
  const notes: MidiNoteOut[] = []
  chords.forEach((chord, index) => {
    const rootPc = pcOf(chord.bass ?? chord.numbers[0] ?? 1)
    const bar = index
    const events = styleId !== '' ? barEvents(backingStyleById(styleId), bar).bass : [
      { beat: 0, length: 2, interval: 0 },
      { beat: 2, length: 2, interval: 7 },
    ]
    for (const event of events) {
      const note = 36 + rootPc + (event.interval ?? 0)
      if (note < 0 || note > 127) continue
      notes.push({
        note, startSec: (bar * 4 + event.beat) * beatSec,
        durationSec: Math.max(0.05, event.length * beatSec * 0.95), velocity: 84, channel: 2,
      })
    }
  })
  return notes
}

/** The style's kit for the progression's bars: kick, snare and closed hat on the General MIDI channel 10. */
function drumNotes(bars: number, bpm: number, styleId: string): MidiNoteOut[] {
  if (styleId === '') return []
  const beatSec = 60 / safeBpm(bpm)
  const style = backingStyleById(styleId)
  const notes: MidiNoteOut[] = []
  for (let bar = 0; bar < bars; bar += 1) {
    const events = barEvents(style, bar)
    for (const [role, pitch] of [['kick', BACKING_DRUM.kick], ['snare', BACKING_DRUM.snare], ['hat', BACKING_DRUM.hat]] as const) {
      for (const beat of events[role]) {
        notes.push({ note: pitch, startSec: (bar * 4 + beat) * beatSec, durationSec: 0.05, velocity: 100, channel: BACKING_DRUM_CHANNEL })
      }
    }
  }
  return notes
}

/** The score's MIDI tracks: the chord pad, the bass (when on) and the drums (when a style is chosen). */
export function harmonyTracks(chords: readonly ScoreChord[], options: ScoreOptions): ScoreTrack[] {
  const tracks: ScoreTrack[] = [{ name: 'Chords', instrument: 'piano', channel: 1, notes: chordPadNotes(chords, options.bpm) }]
  if (options.addBass) tracks.push({ name: 'Bass', instrument: 'triangle', channel: 2, notes: bassNotes(chords, options.bpm, options.style) })
  if (options.style !== '') {
    tracks.push({ name: 'Drums', instrument: 'triangle', channel: BACKING_DRUM_CHANNEL, notes: drumNotes(chords.length, options.bpm, options.style) })
  }
  return tracks
}

/** The notes the Harmony player sounds: the chord pad and the bass (drums are scheduled hit by hit). */
export function harmonyPlaybackNotes(chords: readonly ScoreChord[], options: ScoreOptions): MidiNoteOut[] {
  const out = chordPadNotes(chords, options.bpm)
  if (options.addBass) out.push(...bassNotes(chords, options.bpm, options.style))
  // the pad's own root is left out when the bass plays it, so the low octave stays clear
  return out
}

/** The drum hits of a progression for a live player: the GM pitch and the second it sounds. */
export function harmonyDrumHits(chords: readonly ScoreChord[], options: ScoreOptions): { note: number; startSec: number; velocity: number }[] {
  return drumNotes(chords.length, options.bpm, options.style).map((note) => ({ note: note.note, startSec: note.startSec, velocity: note.velocity }))
}
