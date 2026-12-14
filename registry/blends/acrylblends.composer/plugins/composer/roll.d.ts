// Types for roll.js, which is plain JavaScript so the browser can load it without a build step.
export interface RollItem {
  lane: number
  start: number
  duration: number
}
export interface Bar {
  lane: number
  x: number
  y: number
  width: number
  height: number
  sounding: boolean
}
export const SLOTS: number
export const WINDOW_SECONDS: number
export function laneOf(pitch: number): number
export function laneCenter(lane: number, width: number, slots?: number): number
export function laneWidth(width: number, slots?: number): number
export function yForTime(time: number, now: number, height: number, windowSeconds?: number): number
export function visible(items: readonly RollItem[], now: number, windowSeconds?: number): RollItem[]
export function barsFor(items: readonly RollItem[], now: number, width: number, height: number, windowSeconds?: number, slots?: number): Bar[]
export function soundingLanes(items: readonly RollItem[], now: number): Set<number>
export function endsAt(items: readonly RollItem[]): number
export function fromMidiNotes(notes: readonly { midi: number; time: number; duration: number }[]): RollItem[]
export function fromNumbers(numbers: readonly number[], duration?: number): RollItem[]
export function fromSequence(numbers: readonly number[], step?: number, duration?: number): RollItem[]
export function transposeNumber(number: number, semitones: number): number
export function transposeNumbers(numbers: readonly number[], semitones: number): number[]
export function shiftItems(items: readonly RollItem[], semitones: number): RollItem[]
export function rateItems(items: readonly RollItem[], rate: number): RollItem[]
