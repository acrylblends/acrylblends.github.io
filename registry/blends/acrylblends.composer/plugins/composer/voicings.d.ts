export interface Voicing {
  id: string
  label: string
  notes: number[]
}
export function close(intervals: readonly number[]): number[]
export function inversions(intervals: readonly number[]): number[][]
export function drop(voicing: readonly number[], n?: number): number[]
export function shell(intervals: readonly number[]): number[]
export function quartal(intervals: readonly number[]): number[]
export function voicingsFor(intervals: readonly number[]): Voicing[]
