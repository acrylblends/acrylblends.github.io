/**
 * `ctx.harmony`: the app's harmony in the 1–12 number system, as a service.
 *
 * The engine is pure (see `engine.ts`); this plugin only provides it, so a route, a page or an agent tool asks the
 * same questions and gets the same answers. Mount it after `router` only if something else needs it first: it has no
 * dependencies of its own, so a route plugin that injects `harmony` starts as soon as both are up.
 */
import { type Context, Service } from '@deepseek-ai/cordis'
import { harmonyApi } from './routes.ts'
import { analyzeProject, type ProjectHarmony } from './analyze.ts'
import {
  type ChordSpec,
  type IdentifiedChord,
  type KeyMatch,
  type DiatonicChord,
  type Family,
  type N,
  type Neighbours,
  type Parent,
  type ScaleMatch,
  type ScaleView,
  SCALES,
  type ScaleDef,
  chordFromIntervals,
  chordSymbol,
  identifyChords,
  keysForChords,
  keysForNotes,
  chordsOf,
  circleOfFifths,
  familyModes,
  interval,
  intervalClass,
  invert,
  modeRootsOf,
  neighbours,
  normalizeIntervals,
  numberFromChroma,
  parseChord,
  parentOf,
  pattern,
  relativeMajor,
  relativeMinor,
  scaleById,
  scaleNumbers,
  scaleView,
  scalesContaining,
  toNumber,
  toPc,
  transpose,
} from './engine.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    harmony: Harmony
  }
}

/** Everything a view needs about a key: its chords, its neighbours and its modes. */
export interface KeyView {
  readonly root: N
  readonly family: Family
  readonly scale: ScaleView
  readonly relative: { readonly minor: N | null; readonly major: N | null }
  readonly neighbours: Neighbours
  readonly circle: N[]
  readonly triads: DiatonicChord[]
  readonly sevenths: DiatonicChord[]
  /** The seven modes of the major scale on this tonic, each with its parent. */
  readonly modes: { readonly roman: string; readonly root: N; readonly scale: ScaleDef; readonly parent: Parent | null }[]
}

export class Harmony extends Service {
  constructor(ctx: Context) {
    super(ctx, 'harmony')
  }

  /** The key a project's notes are in, and the chord of each bar (see analyze.ts). */
  analyze(project: unknown): ProjectHarmony {
    return analyzeProject(project)
  }

  /** Every scale the app knows. */
  get scales(): readonly ScaleDef[] {
    return SCALES
  }

  /** The modes of one family, in order. */
  family(family: Family): readonly ScaleDef[] {
    return familyModes(family)
  }

  scale(id: string): ScaleDef | undefined {
    return scaleById(id)
  }

  /** A scale written out from a root: shape, positions, steps, parent. */
  view(root: N, id: string): ScaleView {
    return scaleView(root, id)
  }

  /** The chords a scale builds on its own degrees, triads and sevenths. */
  chords(root: N, id: string, options: { sevenths?: boolean } = {}): DiatonicChord[] {
    return chordsOf(root, id, options)
  }

  /** A key as a page shows it. `minor` is relative minor, and the chords come from the key's own scale. */
  key(root: N, mode: 'major' | 'minor' = 'major', scaleId?: string): KeyView {
    const id = scaleId ?? (mode === 'major' ? 'major:0' : 'major:5')
    const view = scaleView(root, id)
    return {
      root,
      family: view.scale.family,
      scale: view,
      relative: {
        minor: view.scale.family === 'major' && view.scale.rotation === 0 ? relativeMinor(root) : null,
        major: view.scale.family === 'major' && view.scale.rotation === 5 ? relativeMajor(root) : null,
      },
      neighbours: neighbours(root),
      circle: circleOfFifths(root),
      triads: chordsOf(root, id, { sevenths: false }),
      sevenths: chordsOf(root, id, { sevenths: true }),
      modes: modeRootsOf(root).map((m) => ({ ...m, parent: parentOf(m.root, m.scale.id) })),
    }
  }

  /** The chords these numbers spell, one per possible root. */
  identify(numbers: readonly N[]): IdentifiedChord[] {
    return identifyChords(numbers)
  }

  /** The keys these notes fit, best first, with each note's Roman numeral in the key. */
  keysFor(numbers: readonly N[]): KeyMatch[] {
    return keysForNotes(numbers)
  }

  /** The keys these chords fit, best first, with each chord's Roman numeral in the key. */
  keysForChords(symbols: readonly string[]): KeyMatch[] {
    const parsed = symbols.map((symbol) => parseChord(symbol)).filter((chord): chord is ChordSpec => chord !== null)
    return keysForChords(parsed)
  }

  /** Every scale that contains all of these numbers: "find the scales for this chord". */
  scalesFor(numbers: readonly N[], options: { sameRoot?: N } = {}): ScaleMatch[] {
    return scalesContaining(numbers, options)
  }

  /** Parse a chord symbol into numbers, tolerating the spellings a chord pack uses. */
  chord(symbol: string): ChordSpec | null {
    return parseChord(symbol)
  }

  /** Name a set of numbers as a chord, when the set is one the app knows. */
  chordName(numbers: readonly N[], root: N = numbers[0] ?? 1): string | null {
    return chordSymbol(root, numbers)
  }

  /** A chord from a root and root-relative semitones. */
  build(root: N, intervals: readonly number[], symbol?: string): ChordSpec {
    return chordFromIntervals(root, intervals, symbol)
  }

  /** The interval, in semitones and as a name, between two numbers. */
  between(a: N, b: N): { semitones: number; class: number; name: string } {
    const semi = interval(a, b)
    return { semitones: semi, class: intervalClass(a, b), name: INTERVAL_NAMES[semi] ?? '?' }
  }

  normalize(root: N, numbers: readonly N[]): number[] {
    return normalizeIntervals(root, numbers)
  }

  /** The presses of the circle of fifths, as numbers. */
  circle(root: N = 1): N[] {
    return circleOfFifths(root)
  }

  transpose(n: N, k: number): N {
    return transpose(n, k)
  }

  invert(n: N): N {
    return invert(n)
  }

  toNumber(name: string): N | null {
    return toNumber(name)
  }

  toPc(n: N): number {
    return toPc(n)
  }

  fromChroma(chroma: number): N {
    return numberFromChroma(chroma)
  }

  pattern(id: string): string[] {
    return pattern(id)
  }
}

export const INTERVAL_NAMES = [
  'unison',
  'minor 2nd',
  'major 2nd',
  'minor 3rd',
  'major 3rd',
  'perfect 4th',
  'tritone',
  'perfect 5th',
  'minor 6th',
  'major 6th',
  'minor 7th',
  'major 7th',
] as const

/** The plugin: mount it after `router`. */
export const name = 'harmony'
export const inject = ['router'] as const
export function apply(ctx: Context): void {
  // `Service`'s constructor provides `ctx.harmony` itself: registering it again is an error.
  const service = new Harmony(ctx)
  // Under /api so the studio page reaches it through the same prefix (the frame rebases /api/*) and the engine proxy
  // never sees it: this row mounts before the daw row, and the router answers first registered, first served.
  ctx.router.route('/api/harmony', harmonyApi(service))
}
