export interface Harmonised {
  note: number
  chord: number[]
  inScale: boolean
}
export function degreeIndex(scale: readonly number[], note: number): number
export function harmonize(melody: readonly number[], scale: readonly number[], voices?: number): Harmonised[]
