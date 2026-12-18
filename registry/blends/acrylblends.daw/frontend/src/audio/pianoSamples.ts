/**
 * The sampled piano's 30 sample points (Salamander Grand Piano — see public/piano/ATTRIBUTION.txt): one every three
 * semitones from A0 to C8, pitch-shifted by playback rate between them. Import-free, so a node test checks the table.
 */
export const PIANO_SAMPLES: readonly (readonly [name: string, midi: number])[] = [
  ['A0', 21], ['C1', 24], ['Ds1', 27], ['Fs1', 30], ['A1', 33],
  ['C2', 36], ['Ds2', 39], ['Fs2', 42], ['A2', 45], ['C3', 48],
  ['Ds3', 51], ['Fs3', 54], ['A3', 57], ['C4', 60], ['Ds4', 63],
  ['Fs4', 66], ['A4', 69], ['C5', 72], ['Ds5', 75], ['Fs5', 78],
  ['A5', 81], ['C6', 84], ['Ds6', 87], ['Fs6', 90], ['A6', 93],
  ['C7', 96], ['Ds7', 99], ['Fs7', 102], ['A7', 105], ['C8', 108],
]

/** Where the samples are served from (the build copies them from public/piano). */
export const PIANO_URL_BASE = '/piano'

/** The sample covering a note, and the playback rate that turns it into that note. */
export function nearestPianoSample(midi: number): { midi: number; name: string; rate: number } {
  let best = PIANO_SAMPLES[0]!
  for (const sample of PIANO_SAMPLES) {
    if (Math.abs(sample[1] - midi) < Math.abs(best[1] - midi)) best = sample
  }
  return { midi: best[1], name: best[0], rate: Math.pow(2, (midi - best[1]) / 12) }
}

/** The file URL of a sample by its name. */
export function pianoSampleUrl(name: string): string {
  return `${PIANO_URL_BASE}/${name}.mp3`
}
