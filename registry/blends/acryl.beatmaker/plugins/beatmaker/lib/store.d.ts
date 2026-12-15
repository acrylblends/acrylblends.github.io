// Types for lib/store.js, the Beat Maker store types.
import type { BeatMakerState } from './domain.js'
export interface BeatMakerStore { file: string; load(): BeatMakerState; save(state: BeatMakerState): void }
export function fileStore(file: string): BeatMakerStore
