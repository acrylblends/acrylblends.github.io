export interface Suggestion {
  id: string
  label: string
  numbers: number[]
  why: string
}
export function substitutions(numbers: readonly number[]): Suggestion[]
