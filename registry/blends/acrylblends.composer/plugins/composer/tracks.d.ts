export interface Track {
  id: string
  label: string
  instrument: string
  gain: number
  mute: boolean
}
export const TRACKS: readonly Track[]
export function defaultTracks(): Track[]
export function effectiveGain(track: Track | undefined): number
export function setGain(tracks: readonly Track[], id: string, value: number): Track[]
export function toggleMute(tracks: readonly Track[], id: string): Track[]
export function serialize(tracks: readonly Track[]): object[]
export function parse(raw: unknown): Track[]
