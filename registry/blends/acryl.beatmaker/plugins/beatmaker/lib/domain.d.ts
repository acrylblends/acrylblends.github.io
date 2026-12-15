// Types for lib/domain.js, which stays exactly as the earlier ACRYL-app starter had it (pure code, no framework).
export class BeatMakerError extends Error {}
export const TRACKS: string[]
export const STEP_COUNTS: number[]
export const TEMPO: { min: number; max: number }
export const STYLE_NAMES: string[]
export interface Pattern { tempo: number; steps: number; tracks: Record<string, string> }
export interface BeatMakerState { version: number; pattern: Pattern; saved: Record<string, Pattern> }
export function emptyPattern(steps?: number, tempo?: number): Pattern
export function emptyState(): BeatMakerState
export function checkPattern(input: unknown): Pattern
export function checkState(input: unknown): BeatMakerState
export function setPattern(state: BeatMakerState, input: unknown): BeatMakerState
export function setTempo(state: BeatMakerState, tempo: unknown): BeatMakerState
export function setSteps(state: BeatMakerState, steps: unknown): BeatMakerState
export function setStep(state: BeatMakerState, track: unknown, step: unknown, on: unknown): BeatMakerState
export function setTrack(state: BeatMakerState, track: unknown, row: unknown): BeatMakerState
export function clearTrack(state: BeatMakerState, track: unknown): BeatMakerState
export function setBeats(state: BeatMakerState, track: unknown, beats: unknown, options?: { replace?: boolean }): BeatMakerState
export function stepsForBeats(beats: unknown, steps: number): number[]
export function style(state: BeatMakerState, name: unknown): BeatMakerState
export function savePattern(state: BeatMakerState, name: unknown): BeatMakerState
export function loadPattern(state: BeatMakerState, name: unknown): BeatMakerState
export function deletePattern(state: BeatMakerState, name: unknown): BeatMakerState
export function describe(state: BeatMakerState): string
