/**
 * What an export covers: the whole project, one lane, or one section.
 *
 * A scope returns a project prepared for the export — a section becomes a project of its own length (clips cut at its
 * edges and moved to zero, the section's per-lane overrides folded into the lane volumes, its automation shifted),
 * so the same render, MIDI and MusicXML paths run for every scope. Pure: a test can inspect the result.
 */
interface Note { note: number; startSec: number; durationSec: number; velocity?: number; channel?: number }
interface Clip {
  id?: string
  type?: string
  timelineStart?: number
  trimStart?: number
  trimEnd?: number
  notes?: Note[]
  [key: string]: unknown
}
interface Lane {
  id?: string
  name?: string
  settings?: Record<string, unknown>
  clips?: Clip[]
  automation?: { timeSec: number; value: number }[]
  [key: string]: unknown
}
interface Section {
  id?: string
  name?: string
  startSec?: number
  endSec?: number
  overrides?: Record<string, { volume?: number; muted?: boolean }>
}
interface Project {
  bpm?: number
  lanes?: Lane[]
  sections?: Section[]
  loopRegion?: unknown
  [key: string]: unknown
}

export type ExportScope =
  | { kind: 'all' }
  | { kind: 'lane'; laneId: string }
  | { kind: 'section'; sectionId: string }
  | { kind: 'loop' }
  | { kind: 'selection'; startSec: number; endSec: number }

export interface ScopedExport {
  project: Project
  /** The suffix for the file name: ` - Chorus`, ` - Bass`, or empty for the whole project. */
  label: string
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

function cutClip(clip: Clip, from: number, to: number): Clip | null {
  const start = Number(clip.timelineStart ?? 0)
  const trimStart = Number(clip.trimStart ?? 0)
  const trimEnd = Number(clip.trimEnd ?? 0)
  const end = start + Math.max(0, trimEnd - trimStart)
  if (end <= from || start >= to) return null
  const head = Math.max(0, from - start)
  const tail = Math.max(0, end - to)
  const next: Clip = { ...clip }
  next.timelineStart = Math.max(start, from) - from
  next.trimStart = trimStart + head
  next.trimEnd = trimEnd - tail
  if (clip.type === 'midi' && Array.isArray(clip.notes)) {
    const kept = clip.notes
      .filter((n) => Number(n.startSec ?? 0) + Number(n.durationSec ?? 0) > head + 0.0001 && Number(n.startSec ?? 0) < Number(next.trimEnd) - 0.0001)
      .map((n) => {
        const s = Math.max(Number(n.startSec ?? 0), head)
        const e = Math.min(Number(n.startSec ?? 0) + Number(n.durationSec ?? 0), Number(next.trimEnd))
        return { ...n, startSec: s - head, durationSec: Math.max(0.001, e - s) }
      })
    next.notes = kept
  }
  return next
}

/** Cuts every lane to [from, to]: clips trimmed and moved to zero, automation shifted, sections and the loop dropped. */
function cutToRange(copy: Project, from: number, to: number): void {
  for (const lane of copy.lanes ?? []) {
    lane.clips = (lane.clips ?? []).map((clip) => cutClip(clip, from, to)).filter((clip): clip is Clip => clip !== null)
    if (Array.isArray(lane.automation)) {
      const points = lane.automation.filter((p) => p.timeSec >= from && p.timeSec <= to).map((p) => ({ timeSec: p.timeSec - from, value: p.value }))
      // Keep the curve's value at the range start as its first point.
      const atStart = [...lane.automation].filter((p) => p.timeSec <= from).sort((a, b) => b.timeSec - a.timeSec)[0]
      if (atStart && (points.length === 0 || points[0]!.timeSec > 0)) points.unshift({ timeSec: 0, value: atStart.value })
      lane.automation = points.length > 0 ? points : undefined
    }
  }
  delete copy.sections
  delete copy.loopRegion
}

export function scopeProject(project: Project, scope: ExportScope): ScopedExport {
  const copy = clone(project)
  if (scope.kind === 'all') return { project: copy, label: '' }

  if (scope.kind === 'lane') {
    const lane = (copy.lanes ?? []).find((l) => l.id === scope.laneId)
    if (!lane) return { project: copy, label: '' }
    copy.lanes = [lane]
    // Sections stay: their overrides are keyed by lane id and still mean the same for this lane.
    return { project: copy, label: ` - ${lane.name ?? 'Lane'}` }
  }

  if (scope.kind === 'loop') {
    const loop = copy.loopRegion as { start?: number; end?: number; enabled?: boolean } | undefined
    if (!loop || typeof loop.start !== 'number' || typeof loop.end !== 'number' || loop.end <= loop.start) {
      return { project: copy, label: '' }
    }
    cutToRange(copy, Math.max(0, loop.start), loop.end)
    return { project: copy, label: ' - loop' }
  }

  if (scope.kind === 'selection') {
    const from = Math.max(0, scope.startSec)
    const to = Math.max(from + 0.01, scope.endSec)
    cutToRange(copy, from, to)
    return { project: copy, label: ' - selection' }
  }

  const section = (copy.sections ?? []).find((s) => s.id === scope.sectionId)
  if (!section) return { project: copy, label: '' }
  const from = Math.max(0, Number(section.startSec ?? 0))
  const to = Math.max(from + 0.01, Number(section.endSec ?? 0))
  for (const lane of copy.lanes ?? []) {
    // The section's overrides for this lane become the lane's own volume for this export.
    const override = section.overrides?.[lane.id ?? '']
    lane.settings = { ...(lane.settings ?? {}) }
    const volume = Number(lane.settings.volume ?? 1)
    if (override?.muted) lane.settings.muted = true
    else if (typeof override?.volume === 'number') lane.settings.volume = volume * override.volume
  }
  cutToRange(copy, from, to)
  return { project: copy, label: ` - ${section.name ?? 'Section'}` }
}
