// Types for moods.js, plain JavaScript so the browser loads it without a build.
export interface Mood {
  id: string
  label: string
  scaleId: string
  bpm: number
  degrees: number[]
  hint: string
}
export interface Mode {
  id: string
  label: string
}
export interface ChordRow {
  roman: string
  name: string
  numbers: number[]
}
export const MOODS: readonly Mood[]
export const MODES: readonly Mode[]
export function moodById(id: string): Mood | null
export function degreesOf(mood: Mood): number[]
export function chordsFor(key: { sevenths?: ChordRow[]; triads?: ChordRow[] }, mood: Mood): ChordRow[]
export function randomChoice(random?: () => number): { root: number; mood: Mood }
export function clampBpm(bpm: number): number
export function barSeconds(bpm: number): number

export function moodProfile(mood: { contour?: string; register?: number; bpm?: number } | null | undefined): { contour: string; register: number; bpm: number }
