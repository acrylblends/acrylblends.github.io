export const ORDERS: string[]
export function arpeggio(numbers: readonly number[], order?: string): number[]
export function cellLine(arpeggioNotes: readonly number[], cell: readonly number[], length?: number): number[]
export function register(notes: readonly number[], octave?: number): { note: number; octave: number }[]
export function semitone(entry: { note: number; octave?: number }): number
export function patternOver(progression: readonly (number[] | { numbers: number[] })[], options?: { order?: string; cell?: number[] | null; octave?: number; scale?: number[] | null; length?: number }): { chord: number[]; notes: { note: number; octave: number }[] }[]
