export interface Wave {
  type: OscillatorType
  ratio: number
  gain: number
}
export interface Instrument {
  id: string
  label: string
  kind: 'sampled' | 'synth'
  waves: Wave[]
}
export const INSTRUMENTS: readonly Instrument[]
export function instrumentOf(id: string): Instrument
export function defaultInstrument(trackId: string): string
