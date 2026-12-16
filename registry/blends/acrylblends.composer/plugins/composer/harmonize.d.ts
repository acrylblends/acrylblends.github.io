export interface Harmonised {
  note: number
  chord: number[]
  inScale: boolean
}
export function degreeIndex(scale: readonly number[], note: number): number
export function harmonize(melody: readonly number[], scale: readonly number[], voices?: number): Harmonised[]
export const CONSONANCE: { perfect: number[]; imperfect: number[]; dissonant: number[] }
export function consonanceOf(semitones: number): number
export function intervalHarmony(melody: readonly number[], scale: readonly number[], kind?: 'third' | 'sixth' | 'tenth', voices?: number): { note: number; added: number[]; intervals: number[]; consonance: number; inScale: boolean }[]
