/* Instruments for the tracks: the sampled piano, and three synthesised voices built from a few partials so the app
 * stays small. A synth voice is a list of waves — type, ratio (a multiple of the note's frequency) and gain.
 */

export const INSTRUMENTS = [
  { id: 'piano', label: 'Piano', kind: 'sampled', waves: [] },
  {
    id: 'epiano',
    label: 'Electric piano',
    kind: 'synth',
    waves: [
      { type: 'sine', ratio: 1, gain: 1 },
      { type: 'sine', ratio: 2, gain: 0.28 },
      { type: 'triangle', ratio: 4, gain: 0.06 },
    ],
  },
  {
    id: 'bass',
    label: 'Upright bass',
    kind: 'synth',
    waves: [
      { type: 'triangle', ratio: 1, gain: 1 },
      { type: 'sine', ratio: 0.5, gain: 0.55 },
      { type: 'sawtooth', ratio: 2, gain: 0.12 },
    ],
  },
  {
    id: 'strings',
    label: 'Strings',
    kind: 'synth',
    waves: [
      { type: 'sawtooth', ratio: 1, gain: 0.55 },
      { type: 'sawtooth', ratio: 1.006, gain: 0.45 },
      { type: 'triangle', ratio: 2, gain: 0.15 },
    ],
  },
]

export function instrumentOf(id) {
  return INSTRUMENTS.find((instrument) => instrument.id === id) ?? INSTRUMENTS[0]
}

export function defaultInstrument(trackId) {
  return trackId === 'bass' ? 'bass' : trackId === 'strings' ? 'strings' : 'piano'
}
