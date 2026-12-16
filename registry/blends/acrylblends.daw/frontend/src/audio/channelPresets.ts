/**
 * Channel presets: a chain you liked, applied to another channel.
 *
 * A preset is the channel's settings as they are in the mixer — EQ, compressor, filter, drive, chorus, delay,
 * reverb, bitcrush — with a name. They live in this browser (localStorage), so they are there next time without a
 * server or an account; the built-ins below show what the idea is before a person saves their own.
 */
import { defaultChannelSettings, type ChannelSettings } from './mixerEngine'

export interface ChannelPreset {
  id: string
  name: string
  settings: ChannelSettings
  /** Built-ins cannot be deleted. */
  builtIn?: boolean
}

const STORAGE_KEY = 'acryldaw-channel-presets'

/** Three starting points, written as deltas on a flat channel so they stay valid if the defaults change. */
function builtIns(): ChannelPreset[] {
  const base = defaultChannelSettings()
  return [
    {
      id: 'builtin-warm-pad',
      name: 'Warm pad',
      builtIn: true,
      settings: {
        ...base,
        pan: 0,
        reverb: { mix: 0.22 },
        filter: { enabled: true, type: 'lowpass', frequency: 9000, resonance: 0.7 },
        eq: { low: 1, mid: -1, high: -2 },
        comp: { threshold: -20, ratio: 2 },
      },
    },
    {
      id: 'builtin-tight-drums',
      name: 'Tight drums',
      builtIn: true,
      settings: {
        ...base,
        eq: { low: 2, mid: -1, high: 2 },
        comp: { threshold: -18, ratio: 4 },
        distortion: { enabled: true, amount: 0.18, mix: 0.15 },
      },
    },
    {
      id: 'builtin-bright-vocal',
      name: 'Bright vocal',
      builtIn: true,
      settings: {
        ...base,
        eq: { low: -2, mid: 1, high: 3 },
        comp: { threshold: -24, ratio: 3 },
        reverb: { mix: 0.12 },
        delay: { enabled: true, time: 0.24, feedback: 0.18, mix: 0.08 },
      },
    },
  ]
}

/** Every preset: the built-ins, then the ones this browser saved, newest first. */
export function loadPresets(): ChannelPreset[] {
  let saved: ChannelPreset[] = []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    if (Array.isArray(parsed)) {
      saved = parsed.filter((item): item is ChannelPreset =>
        typeof item === 'object' && item !== null && typeof (item as ChannelPreset).name === 'string' && typeof (item as ChannelPreset).settings === 'object')
    }
  } catch {
    // a broken or blocked store just means no saved presets
  }
  return [...saved, ...builtIns()]
}

/** Saves a chain under a name; saving the same name again replaces it. */
export function savePreset(name: string, settings: ChannelSettings): ChannelPreset[] {
  const trimmed = name.trim()
  if (trimmed === '') return loadPresets()
  const saved = loadPresets().filter((preset) => !preset.builtIn && preset.name !== trimmed)
  saved.unshift({ id: `preset-${crypto.randomUUID()}`, name: trimmed, settings: JSON.parse(JSON.stringify(settings)) as ChannelSettings })
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved.filter((preset) => !preset.builtIn)))
  } catch {
    // storage full or blocked: the preset lives for this session only
  }
  return loadPresets()
}

/** Removes a saved preset by id; built-ins are ignored. */
export function removePreset(id: string): ChannelPreset[] {
  const saved = loadPresets().filter((preset) => !preset.builtIn && preset.id !== id)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  } catch {
    // ignore
  }
  return loadPresets()
}
