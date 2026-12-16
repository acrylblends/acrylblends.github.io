/**
 * Mixing through the agent's hands: the pure part of `daw_mix` and `daw_section_mix`.
 *
 * A patch is a few optional fields; a channel's settings stay a normal object, so a lane saved by an older editor
 * (no sends) only gains what the patch sets. Values are clamped to their fader ranges rather than refused, the way a
 * fader stops at its end.
 */
export interface MixPatch {
  volume?: number
  pan?: number
  muted?: boolean
  solo?: boolean
  reverbSend?: number
  delaySend?: number
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value))

/** The settings with the patch applied. `master` has no pan, mute, solo or sends. */
export function applyMixPatch(settings: Record<string, unknown>, patch: MixPatch, master = false): Record<string, unknown> {
  const next: Record<string, unknown> = { ...settings }
  if (patch.volume !== undefined) next.volume = clamp(patch.volume, 0, 2)
  if (!master) {
    if (patch.pan !== undefined) next.pan = clamp(patch.pan, -1, 1)
    if (patch.muted !== undefined) next.muted = patch.muted
    if (patch.solo !== undefined) next.solo = patch.solo
    if (patch.reverbSend !== undefined || patch.delaySend !== undefined) {
      const sends = { ...((next.sends as { reverb?: number; delay?: number } | undefined) ?? {}) }
      if (patch.reverbSend !== undefined) sends.reverb = clamp(patch.reverbSend, 0, 1)
      if (patch.delaySend !== undefined) sends.delay = clamp(patch.delaySend, 0, 1)
      next.sends = sends
    }
  }
  return next
}

/** The lane id a key names (its id, or its name without case). Null when neither matches. */
export function findLaneId(lanes: readonly { id?: string; name?: string }[], key: string): string | null {
  const wanted = key.trim().toLowerCase()
  const lane = lanes.find((l) => l.id === key) ?? lanes.find((l) => (l.name ?? '').toLowerCase() === wanted)
  return lane?.id ?? null
}

/** The section id a key names (its id, or its name without case). Null when neither matches. */
export function findSectionId(sections: readonly { id?: string; name?: string }[], key: string): string | null {
  const wanted = key.trim().toLowerCase()
  const section = sections.find((s) => s.id === key) ?? sections.find((s) => (s.name ?? '').toLowerCase() === wanted)
  return section?.id ?? null
}

/** A section's per-lane override with the patch merged into the lane's entry. */
export function setSectionOverride(
  overrides: Record<string, { volume?: number; muted?: boolean }> | undefined,
  laneId: string,
  patch: { volume?: number; muted?: boolean },
): Record<string, { volume?: number; muted?: boolean }> {
  const next = { ...(overrides ?? {}) }
  const entry = { ...(next[laneId] ?? {}) }
  if (patch.volume !== undefined) entry.volume = clamp(patch.volume, 0, 2)
  if (patch.muted !== undefined) entry.muted = patch.muted
  next[laneId] = entry
  return next
}
