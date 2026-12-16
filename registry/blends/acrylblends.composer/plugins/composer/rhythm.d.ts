export function euclidean(steps: number, pulses: number): number[]
export function rotate(pattern: readonly number[], by: number): number[]
export function gaps(pattern: readonly number[]): number[]
export function evenness(pattern: readonly number[]): number
export function density(pattern: readonly number[]): number
export function patternString(pattern: readonly number[]): string

export const CLAVES: Record<string, string>
export function clave(name: string): number[]
export function oddness(pattern: readonly number[]): number
export function depth(pattern: readonly number[]): number
export function layer(...patterns: readonly number[][]): number[]
export function inMeter(pattern: readonly number[], meter?: string): number[]
