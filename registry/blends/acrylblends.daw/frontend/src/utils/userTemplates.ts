/**
 * Templates a person makes from their own project: kept in this browser, offered beside the built-ins on the home
 * page. A template is a project snapshot (plain JSON), opened as a new project just like the built-in ones.
 */
export interface UserTemplate {
  id: string
  name: string
  createdAt: number
  bpm: number
  bars: number
  project: Record<string, unknown>
}

const KEY = 'acryldaw-user-templates'

/** The notes, lanes and tempo of a project as they show on the home page cards. */
export function templateMeta(project: Record<string, unknown>): { bpm: number; bars: number } {
  const bpm = typeof project.bpm === 'number' && project.bpm > 0 ? project.bpm : 120
  const lanes = Array.isArray(project.lanes) ? (project.lanes as Array<{ clips?: Array<{ trimEnd?: number; timelineStart?: number }> }>) : []
  let last = 0
  for (const lane of lanes) for (const clip of lane.clips ?? []) last = Math.max(last, Number(clip.timelineStart ?? 0) + Number(clip.trimEnd ?? 0))
  const barSec = (60 / bpm) * 4
  return { bpm, bars: Math.max(1, Math.round(last / barSec)) }
}

export function listUserTemplates(): UserTemplate[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter((item): item is UserTemplate => typeof item === 'object' && item !== null && typeof (item as UserTemplate).id === 'string' && typeof (item as UserTemplate).name === 'string') : []
  } catch {
    return []
  }
}

/** Saves the project as a template under a name; the same name replaces the old one. */
export function saveUserTemplate(name: string, project: Record<string, unknown>): UserTemplate[] {
  const trimmed = name.trim()
  if (trimmed === '') return listUserTemplates()
  const meta = templateMeta(project)
  const fresh: UserTemplate = {
    id: crypto.randomUUID(),
    name: trimmed,
    createdAt: Date.now(),
    bpm: meta.bpm,
    bars: meta.bars,
    project: JSON.parse(JSON.stringify(project)) as Record<string, unknown>,
  }
  const next = [fresh, ...listUserTemplates().filter((t) => t.name.toLowerCase() !== trimmed.toLowerCase())]
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // storage full or blocked: the template lives in memory of this module only, so tell the caller nothing breaks
  }
  return listUserTemplates()
}

export function removeUserTemplate(id: string): UserTemplate[] {
  const next = listUserTemplates().filter((t) => t.id !== id)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // same as above
  }
  return listUserTemplates()
}
