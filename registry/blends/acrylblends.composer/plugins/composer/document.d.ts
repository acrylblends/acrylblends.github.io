export const VERSION: number
export interface ProgressionChord { numbers: number[]; root?: number; label?: string }
export interface ComposerDocument {
  version: number
  key: { root: number; mode: 'major' | 'minor'; scaleId: string }
  progression: ProgressionChord[]
  chart: string
  melody: (number | { midi: number; time?: number; duration?: number })[]
  style: string
  bpm: number
  transpose: number
  signature: string
}
export function emptyDocument(): ComposerDocument
export function parse(raw: unknown): ComposerDocument
export function serialize(document: unknown): string
export function update(document: unknown, patch: Partial<ComposerDocument>): ComposerDocument
export function editProgression(document: unknown, action: { type: 'add'; chord: ProgressionChord } | { type: 'remove' | 'replace'; index: number; chord?: ProgressionChord } | { type: 'move'; from: number; to: number }): ComposerDocument
