export interface Chord {
  label: string
  numbers: number[]
}
export interface MelodyNote {
  midi: number
  time: number
  duration: number
}
export function move<T extends Chord>(items: readonly T[], from: number, to: number): T[]
export function duplicate<T extends Chord>(items: readonly T[], index: number): T[]
export function remove<T extends Chord>(items: readonly T[], index: number): T[]
export function borrowed(root: number): Chord[]
export function melodyKeys(scaleNumbers: readonly number[], octave?: number): number[]
export function quantize(notes: readonly MelodyNote[], step: number): MelodyNote[]
export function melodyEnd(notes: readonly MelodyNote[]): number
