export interface MelodyNote { degree: number; start: number; duration: number; bold: number; strong: boolean }
export function writeMelody(options: { progression: readonly { numbers: readonly number[] }[]; scale: readonly number[]; bars?: number; seed?: number; bold?: number; density?: number }): MelodyNote[]
export function boldness(notes: readonly MelodyNote[], progression: readonly { numbers: readonly number[] }[], scale: readonly number[]): number
