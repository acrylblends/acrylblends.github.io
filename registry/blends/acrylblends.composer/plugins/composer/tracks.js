/* Tracks: one per part, each with a gain, a mute and an instrument. The document owns them, so a screen change or a
 * reload never forgets what you turned down.
 */

export const TRACKS = [
  { id: 'chords', label: 'Chords', instrument: 'piano', gain: 1, mute: false },
  { id: 'bass', label: 'Bass', instrument: 'upright', gain: 1, mute: false },
  { id: 'drums', label: 'Drums', instrument: 'kit', gain: 1, mute: false },
  { id: 'melody', label: 'Melody', instrument: 'piano', gain: 1, mute: false },
]

export function defaultTracks() {
  return TRACKS.map((track) => ({ ...track }))
}

/** The gain a part actually sounds at: its fader, or silence when muted. */
export function effectiveGain(track) {
  if (!track || track.mute) return 0
  return Math.max(0, Math.min(1, Number(track.gain) || 0))
}

export function setGain(tracks, id, value) {
  return tracks.map((track) => (track.id === id ? { ...track, gain: Math.max(0, Math.min(1, Number(value) || 0)) } : track))
}

export function toggleMute(tracks, id) {
  return tracks.map((track) => (track.id === id ? { ...track, mute: !track.mute } : track))
}

export function serialize(tracks) {
  return tracks.map((track) => ({ id: track.id, gain: track.gain, mute: track.mute, instrument: track.instrument }))
}

export function parse(raw) {
  if (!Array.isArray(raw)) return defaultTracks()
  return TRACKS.map((base) => {
    const found = raw.find((candidate) => candidate?.id === base.id)
    return { ...base, gain: typeof found?.gain === 'number' ? Math.max(0, Math.min(1, found.gain)) : base.gain, mute: Boolean(found?.mute), instrument: typeof found?.instrument === 'string' ? found.instrument : base.instrument }
  })
}
