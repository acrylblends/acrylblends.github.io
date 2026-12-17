import { defineStore } from 'pinia'

/** A reference handed from the editor ("Use as reference" on a clip) to whichever Create form takes it. */
export interface PendingReference {
  sourceUrl: string
  sourceLabel: string
}

export const useReferenceStore = defineStore('reference', {
  state: () => ({ pending: null as PendingReference | null, lastLabel: null as string | null }),
  actions: {
    set(reference: PendingReference) {
      this.pending = { ...reference }
    },
    /** The form that takes it clears it, so it is used once. */
    take(): PendingReference | null {
      const p = this.pending
      this.pending = null
      if (p) this.lastLabel = p.sourceLabel
      return p
    },
    clearLast() {
      this.lastLabel = null
    },
  },
})
