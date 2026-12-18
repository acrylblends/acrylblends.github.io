export interface HookNote {
  degree: number
  start: number
  duration: number
}
export interface Rhythm {
  id: string
  label: string
  beats: number[]
}
export interface Contour {
  id: string
  label: string
  shape: (at: number) => number
}
export interface HookOptions {
  seed?: number
  count?: number
  bars?: number
  scaleSize?: number
  rhythm?: Rhythm
  contour?: Contour
  chordTones?: number[]
}
export function syllables(line: string): number
export const RHYTHMS: readonly Rhythm[]
export const CONTOURS: readonly Contour[]
export function randomFrom(seed: number): () => number
export function rhythmSlots(rhythm: Rhythm, bars: number, count: number, beatsPerBar?: number): { start: number; duration: number }[]
export function makeHook(options?: HookOptions): { notes: HookNote[]; rhythm: string; contour: string }
export function toMidi(notes: readonly HookNote[], scaleNumbers: readonly number[], octave?: number): { midi: number; time: number; duration: number }[]
export function variations(options?: { count?: number; bars?: number; scaleSize?: number }): ({ notes: HookNote[]; rhythm: string; contour: string; label: string })[]

export function hooksOnGroove(pattern: readonly number[], options?: { seed?: number; count?: number; scaleSize?: number; contours?: readonly { id: string; label: string; shape: (at: number) => number }[]; chordTones?: readonly number[] }): { label: string; notes: { degree: number; onset: number; steps: number }[]; pattern: number[] }[]
