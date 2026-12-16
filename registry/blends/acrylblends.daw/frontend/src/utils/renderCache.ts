/**
 * Render reuse: the last offline render is kept with a signature of what made it (the project's shape, without the
 * settings' object identity), so a second Export of an unchanged project does not render the audio again — the same
 * buffer is normalised and encoded. Loudness is applied after the render, so changing the loudness target still
 * reuses it; changing any note, clip, section or lane setting changes the signature.
 *
 * Pure: the signature is a plain string a test can compare.
 */
interface AnyProject {
  bpm?: number
  lanes?: Array<{ id?: string; name?: string; automation?: unknown; clips?: Array<Record<string, unknown>>; settings?: unknown }>
  master?: unknown
  sections?: unknown
  loopRegion?: unknown
  rippleEdit?: unknown
  pxPerSecond?: unknown
}

/** A stable description of what the render depends on. */
export function renderSignature(project: unknown): string {
  const p = (project ?? {}) as AnyProject
  const lanes = (p.lanes ?? []).map((lane) => ({
    id: lane.id,
    name: lane.name,
    clips: (lane.clips ?? []).map((clip) => {
      // Notes describe the audio; ids are regenerated per copy and do not change what is heard.
      const { id: _id, ...rest } = clip
      return rest
    }),
    settings: lane.settings,
    automation: lane.automation,
  }))
  const shape = {
    bpm: p.bpm,
    lanes,
    master: p.master,
    sections: p.sections,
    loop: p.loopRegion,
  }
  return JSON.stringify(shape)
}
