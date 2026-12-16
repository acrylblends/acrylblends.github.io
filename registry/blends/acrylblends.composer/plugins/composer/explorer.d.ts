export interface Chords { root: number; quality: string; numbers: number[]; roman?: string }
export function diatonic(root: number, keyType?: string): Chords[]
export function secondaryDominants(root: number): { of: string; target: number; dominant: { label: string } & Chords; ii: { label: string } & Chords; substitute: { label: string } & Chords }[]
export function chordScales(root: number, keyType?: string): (Chords & { scaleId: string })[]
export function explore(root: number, keyType?: string): {
  root: number
  keyType: string
  diatonic: Chords[]
  secondary: ReturnType<typeof secondaryDominants>
  chordScales: (Chords & { scaleId: string })[]
}
