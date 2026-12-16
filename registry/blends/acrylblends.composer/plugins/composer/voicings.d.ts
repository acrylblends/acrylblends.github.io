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
export function rootless(intervals: readonly number[]): number[]
export const soWhat: (intervals: readonly number[]) => number[]
export function withTensions(intervals: readonly number[], scaleIntervals: readonly number[], max?: number): number[]
export function movement(a: readonly number[], b: readonly number[]): number
export function voiceLead(progression: readonly (number[] | { intervals?: number[]; numbers?: number[] })[]): { label: string; notes: number[]; movementFromPrevious: number }[]
