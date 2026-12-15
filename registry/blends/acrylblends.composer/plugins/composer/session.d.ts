export interface Signature {
  id: string
  beats: number
  unit: number
  label: string
}
export const SIGNATURES: readonly Signature[]
export function signatureOf(id: string): Signature
export function beatSeconds(bpm: number, id?: string): number
export function barLength(bpm: number, id?: string): number
export function countInSeconds(bpm: number, id?: string, bars?: number): number
export function clampBpm(bpm: number): number
export function tapTempo(times: readonly number[]): number | null
export function loopRange(from: number, to: number, bars: number): { from: number; to: number; bars: number }
export function faderGain(value: number): number
export function barAt(seconds: number, bpm: number, id?: string): number
