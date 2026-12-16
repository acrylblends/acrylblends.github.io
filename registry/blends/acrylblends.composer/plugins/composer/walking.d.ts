export interface WalkingBar {
  root: number
  notes: number[]
  approach: string
}
export function walkingBass(progression: readonly { root?: number; numbers?: number[] }[]): WalkingBar[]
