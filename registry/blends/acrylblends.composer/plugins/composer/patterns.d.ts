export interface CompNote { beat: number; length: number; chord?: boolean }
export interface BassNote { beat: number; length: number; interval: number }
export interface Style {
  id: string
  label: string
  kick: number[]
  snare: number[]
  hat: number[]
  bass: BassNote[]
  comp: CompNote[]
}
export interface SectionEvent {
  role: 'kick' | 'snare' | 'hat' | 'bass' | 'comp'
  bar: number
  beat: number
  length?: number
  interval?: number
  chord?: boolean
}
export const STYLES: readonly Style[]
export const DRUM: { kick: number; snare: number; hat: number }
export function styleById(id: string): Style
export function barEvents(style: Style, bar?: number): {
  kick: number[]
  snare: number[]
  hat: number[]
  bass: BassNote[]
  comp: CompNote[]
}
export function sectionEvents(style: Style, bars: number): SectionEvent[]
