export interface KeyChord {
  root: number
  quality: string
  numbers: number[]
  label: string
}
export function keyChords(root: number, mode?: 'major' | 'minor'): KeyChord[]
export function pivotChords(fromRoot: number, toRoot: number, fromMode?: 'major' | 'minor', toMode?: 'major' | 'minor'): (KeyChord & { inTo: string })[]
