export const TRANSFORMS: string[]
export interface MotifNote { degree: number; start: number; duration: number }
export function develop(notes: readonly MotifNote[], kind: string, options?: { scaleSize?: number; steps?: number; repeats?: number }): MotifNote[]
export function plan(notes: readonly MotifNote[], kinds?: string[], options?: { scaleSize?: number; steps?: number; repeats?: number }): { kind: string; notes: MotifNote[] }[]
