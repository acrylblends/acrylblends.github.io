export function transitionMatrix(notes: readonly { degree: number }[]): Record<number, Record<number, number>>
export function row(matrix: Record<number, Record<number, number>>, degree: number): [number, number][]
export function markovLine(notes: readonly { degree: number }[], options?: { length?: number; seed?: number; scaleSize?: number; start?: number | null }): { degree: number; start: number; duration: number }[]
export function surprise(notes: readonly { degree: number }[], matrix: Record<number, Record<number, number>>): number
