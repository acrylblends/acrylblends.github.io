export interface KeyArea { root: number; mode: 'major' | 'minor'; from: number; to: number }
export interface RoadBar { bar: number; numbers: number[] }
export function bestKey(numbers: readonly number[]): { root: number; mode: 'major' | 'minor' }
export function numeralIn(numbers: readonly number[], root: number, mode: string): string
export function keyAreas(bars: readonly RoadBar[]): KeyArea[]
export function pivotsBetween(from: KeyArea, to: KeyArea): number[]
export function namedProgressions(numerals: readonly string[]): string[]
export function roadmap(bars: readonly RoadBar[]): { areas: KeyArea[]; perBar: { bar: number; numbers: number[]; key: KeyArea; numeral: string }[]; transitions: { from: KeyArea; to: KeyArea; pivots: number[] }[]; names: { area: KeyArea; names: string[] }[] }
