/**
 * The editor's two modes. Write edits the lanes (the console folded away): its toolbar keeps seven controls at rest —
 * Play, zoom, tempo, the tool palette, Magnet, Loop and More; everything else lives in More or in Mix. Mix shows the
 * console under the lanes. The list is the budget the onboarding test checks.
 */
export type EditorMode = 'write' | 'mix'

/** The controls a Write-mode toolbar shows before More is opened. */
export const WRITE_PRIMARY_CONTROLS = ['play', 'zoom', 'bpm', 'tools', 'magnet', 'loop', 'more'] as const

/** Write mode holds at most this many controls at rest (the constitution's rule). */
export const WRITE_CONTROL_BUDGET = 7

/** A stored mode value, or write when it is missing or unknown. */
export function storedEditorMode(stored: string | null): EditorMode {
  return stored === 'mix' ? 'mix' : 'write'
}
