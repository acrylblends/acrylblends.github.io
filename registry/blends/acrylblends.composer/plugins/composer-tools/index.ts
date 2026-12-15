/**
 * The composer's tools for the agent (`composer_key`, `composer_scales_for`, `composer_chord`, `pack_status`,
 * `pack_find`).
 *
 * The agent manages this app, so it has to be able to read it: ask for a key's chords, find the scales a set of
 * numbers belongs to, and find a shape in the Unison pack. Every input and answer is in numbers (1 = C … 12 = B);
 * the descriptions say so, because that is the part a model gets wrong.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '../agent/index.ts'
import type {} from '../harmony/index.ts'
import type { N } from '../harmony/engine.ts'
import type {} from '../pack/index.ts'
import type {} from '../composer/index.ts'
import type { Tool } from '../agent/tools.ts'

const OBJECT = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})

const number = (description: string) => ({ type: 'number', description, minimum: 1, maximum: 12 })
const text = (description: string) => ({ type: 'string', description })

/** The numbers in an input, however the model wrote them: `1,5,8,12`, `1 5 8 12`, or an array. */
function readNumbers(value: unknown): N[] | null {
  if (Array.isArray(value)) {
    const out = value.map(Number)
    return out.every((n) => Number.isInteger(n) && n >= 1 && n <= 12) ? out : null
  }
  if (typeof value === 'string') {
    const out = value
      .split(/[,\s]+/)
      .filter(Boolean)
      .map(Number)
    return out.length > 0 && out.every((n) => Number.isInteger(n) && n >= 1 && n <= 12) ? out : null
  }
  return null
}

const rootOf = (value: unknown): N => {
  const n = Number(value ?? 1)
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : 1
}

export function composerTools(ctx: Context): Tool[] {
  const { harmony, pack, composer } = ctx
  return [
    {
      description:
        'The chords of a key, in the chromatic number system where 1 = C … 12 = B and sharps only. Answers the scale (shape, positions, step pattern, parent key), the diatonic triads and sevenths with Roman numerals and their numbers, and the seven modes on that root with their parents.',
      parameters: OBJECT({
        root: number('The tonic as a number: 1 = C, 2 = C#, … 12 = B.'),
        mode: { type: 'string', enum: ['major', 'minor'], description: 'Major (default) or natural minor.' },
        scaleId: text('Optional scale id from composer_scales, e.g. "major:1" for Dorian; overrides mode.'),
      }, ['root']),
      run: (input) => {
        const body = (input ?? {}) as { root?: unknown; mode?: unknown; scaleId?: unknown }
        const key = harmony.key(rootOf(body.root), body.mode === 'minor' ? 'minor' : 'major', typeof body.scaleId === 'string' ? body.scaleId : undefined)
        return {
          root: key.root,
          scale: key.scale.scale.name,
          shape: key.scale.shape,
          positions: key.scale.positions,
          pattern: key.scale.pattern,
          parent: key.scale.parent === null ? null : { root: key.scale.parent.root, label: key.scale.parent.label },
          triads: key.triads.map((c) => ({ degree: c.roman, chord: c.symbol, numbers: c.numbers })),
          sevenths: key.sevenths.map((c) => ({ degree: c.roman, chord: c.symbol, numbers: c.numbers })),
          modes: key.modes.map((m) => ({ degree: m.roman, mode: m.scale.name, root: m.root, parent: m.parent?.label ?? null })),
        }
      },
    },
    {
      description:
        'The scales that contain every one of these numbers: "which scale can I play over this chord". Numbers are pitch classes, 1 = C … 12 = B (sharps only); a chord is a set of them, e.g. 1,5,8,12 for a major seventh on C. Scales on the chord\'s own root come first.',
      parameters: OBJECT({
        numbers: { type: 'array', items: { type: 'number', minimum: 1, maximum: 12 }, description: 'The pitch classes of the chord.' },
        root: number('Optional: prefer scales on this root.'),
      }, ['numbers']),
      run: (input) => {
        const body = (input ?? {}) as { numbers?: unknown; root?: unknown }
        const numbers = readNumbers(body.numbers)
        if (numbers === null || numbers.length === 0) return { error: 'numbers must be pitch classes 1–12, e.g. [1,5,8,12]' }
        const root = body.root === undefined ? undefined : rootOf(body.root)
        const matches = harmony.scalesFor(numbers, root === undefined ? {} : { sameRoot: root })
        return {
          numbers,
          scales: matches.map((m) => ({ root: m.root, scale: m.scale.name, id: m.scale.id, parent: m.parent?.label ?? null })),
        }
      },
    },
    {
      description:
        'Read a chord symbol into numbers. Answers the root, the pitch classes (1 = C … 12 = B), the numbers relative to the root, and the intervals. Understands the spellings a chord pack uses (`Cmaj6Add9`, `Bm7Add11(b5)`, `G;B`).',
      parameters: OBJECT({ symbol: text('The chord symbol, e.g. Bb7 or Cmaj7.') }, ['symbol']),
      run: (input) => {
        const symbol = String((input as { symbol?: unknown })?.symbol ?? '')
        const chord = harmony.chord(symbol)
        if (chord === null) return { symbol, error: 'not a chord this app can read' }
        return { symbol, name: chord.symbol, root: chord.root, numbers: chord.numbers, relative: chord.relative, intervals: chord.intervals }
      },
    },
    {
      description:
        'Name a set of notes in numbers: which chords they spell (one per possible root) and which keys they fit, best first, with each note\'s Roman numeral in that key. Numbers are pitch classes, 1 = C … 12 = B.',
      parameters: OBJECT({
        numbers: { type: 'array', items: { type: 'number', minimum: 1, maximum: 12 }, description: 'The notes, e.g. [1,5,8,12].' },
      }, ['numbers']),
      run: (input) => {
        const numbers = readNumbers((input as { numbers?: unknown })?.numbers)
        if (numbers === null || numbers.length === 0) return { error: 'numbers must be pitch classes 1–12' }
        return {
          numbers,
          chords: harmony.identify(numbers),
          keys: harmony.keysFor(numbers).slice(0, 6),
        }
      },
    },
    {
      description:
        'Which key a progression is in. Give chord symbols (["C","Am","F","G"]) or numbers, and get the keys ranked best first, each with the Roman numeral of every chord in it. This is "name that key".',
      parameters: OBJECT({
        chords: { type: 'array', items: { type: 'string' }, description: 'Chord symbols, e.g. ["C","Am","F","G"].' },
        numbers: { type: 'array', items: { type: 'number', minimum: 1, maximum: 12 }, description: 'Or the notes, as pitch classes.' },
      }),
      run: (input) => {
        const body = (input ?? {}) as { chords?: unknown; numbers?: unknown }
        if (Array.isArray(body.chords) && body.chords.length > 0) {
          const symbols = body.chords.map(String)
          return { chords: symbols, keys: harmony.keysForChords(symbols).slice(0, 6) }
        }
        const numbers = readNumbers(body.numbers)
        if (numbers === null || numbers.length === 0) return { error: 'give chords or numbers' }
        return { numbers, keys: harmony.keysFor(numbers).slice(0, 6) }
      },
    },
    {
      description:
        'Set the progression on the open page and optionally play it. Give Roman numerals of the key (["I","vi","IV","V"]), a root (1 = C … 12 = B) and a mode; the page fills the progression and, with play, plays it as a backing track. This is how the agent composes for the user.',
      parameters: OBJECT({
        root: number('The key, as a number: 1 = C … 12 = B.'),
        mode: { type: 'string', enum: ['major', 'minor'], description: 'Major (default) or natural minor.' },
        romans: { type: 'array', items: { type: 'string' }, description: 'Roman numerals of that key, e.g. ["I","vi","IV","V"].' },
        play: { type: 'boolean', description: 'Play it on the page when it is set.' },
      }, ['root', 'romans']),
      run: (input) => {
        const body = (input ?? {}) as { root?: unknown; mode?: unknown; romans?: unknown; play?: unknown }
        const root = rootOf(body.root)
        const mode = body.mode === 'minor' ? 'minor' : 'major'
        const rows = harmony.chords(root, mode === 'minor' ? 'major:5' : 'major:0')
        const wanted = Array.isArray(body.romans) ? body.romans.map(String) : []
        const chords = wanted
          .map((token) => {
            const key = token.replace(/[°ø+]/g, '').trim().toLowerCase()
            const row = rows.find((candidate) => candidate.roman.replace(/[°ø+]/g, '').trim().toLowerCase() === key)
            return row === undefined ? null : { label: `${row.roman} ${row.symbol}`, numbers: row.numbers }
          })
          .filter((chord): chord is { label: string; numbers: number[] } => chord !== null)
        if (chords.length === 0) return { error: 'none of those Roman numerals are in the key', available: rows.map((row) => row.roman) }
        composer.send({ type: 'progression', root, mode, chords, play: body.play === true })
        return { sent: true, root, mode, chords }
      },
    },
    {
      description:
        'Apply a mood to the open page: it sets the mode, the tempo and a progression, and plays it. Moods: happy, sad, dark, epic, dreamy. This is "make me something sad in F#".',
      parameters: OBJECT({
        mood: text('One of the moods, e.g. sad.'),
        root: number('Optional key: 1 = C … 12 = B.'),
        play: { type: 'boolean', description: 'Play it when it is applied (default true).' },
      }, ['mood']),
      run: (input) => {
        const body = (input ?? {}) as { mood?: unknown; root?: unknown; play?: unknown }
        const moodId = String(body.mood ?? '')
        const known = composer.moods()
        const found = known.find((mood) => mood.id === moodId.toLowerCase())
        if (found === undefined) return { error: 'unknown mood', moods: known.map((mood) => mood.id) }
        const root = body.root === undefined ? 1 : rootOf(body.root)
        const result = composer.moodChords(root, found.id)
        composer.send({ type: 'mood', mood: found.id, root, bpm: result?.bpm, play: body.play !== false })
        return { sent: true, mood: found.label, root, bpm: result?.bpm, chords: result?.chords }
      },
    },
    {
      description:
        'Compose a section from one sentence: "dark 8-bar verse in F#", "something sad to hum over". Picks the mood, the key (unless given), a style, a progression with one borrowed chord, and a two-bar motif; sends it all to the open page, which renders and plays it. This is the fastest way to give the user something to react to.',
      parameters: OBJECT({
        brief: text('What the user wants, in their words. Mood words are read: sad, dark, happy, epic, dreamy.'),
        root: number('Optional key: 1 = C … 12 = B. Random when absent.'),
        bars: { type: 'number', description: 'How many bars (4, 8 or 16; default 8).' },
        play: { type: 'boolean', description: 'Play it when it lands (default true).' },
      }, ['brief']),
      run: (input) => {
        const body = (input ?? {}) as { brief?: unknown; root?: unknown; bars?: unknown; play?: unknown }
        const brief = String(body.brief ?? '')
        const lower = brief.toLowerCase()
        const moods = composer.moods()
        const named = moods.find((mood) => lower.includes(mood.id)) ?? (lower.includes('melancholy') ? moods.find((m) => m.id === 'sad') : undefined)
        const mood = named ?? moods.find((m) => m.id === 'happy') ?? moods[0]
        if (mood === undefined) return { error: 'no moods are available' }
        const root = body.root === undefined ? Math.floor(Math.random() * 12) + 1 : rootOf(body.root)
        const bars = [4, 8, 16].includes(Number(body.bars)) ? Number(body.bars) : 8

        const built = composer.moodChords(root, mood.id)
        if (built === null) return { error: 'cannot build that mood' }
        // One borrowed chord, in the second half, for colour: bVI on a minor-ish mood, bVII on a bright one.
        const minorish = ['sad', 'dark'].includes(mood.id)
        const borrowedChord = minorish ? harmony.build(root, [0, 4, 7], undefined) : harmony.build(((root + 10 - 1) % 12) + 1, [0, 4, 7], undefined)
        const label = minorish ? 'bVI' : 'bVII'
        const chords = built.chords.map((chord) => ({ ...chord }))
        const target = bars >= 8 ? Math.min(4, chords.length - 1) : Math.min(2, chords.length - 1)
        chords[target] = { label: `${label} ${borrowedChord.symbol}`, numbers: borrowedChord.numbers }

        // A two-bar motif on the scale, the same shape whatever the key.
        const scale = harmony.key(root, mood.scaleId === 'major:5' ? 'minor' : 'major', mood.scaleId).scale.numbers
        const shape = mood.id === 'sad' ? [2, 1, 0, 2] : mood.id === 'dark' ? [0, 1, 3, 1] : [0, 2, 4, 2]
        const melody = shape.map((degree, index) => ({
          midi: 59 + (scale[degree] ?? scale[0]) + 12,
          time: index * 0.5,
          duration: 0.45,
        }))

        const style = mood.id === 'sad' || mood.id === 'epic' ? 'ballad' : mood.id === 'dark' ? 'drive' : 'pop'
        composer.send({ type: 'sketch', root, mode: mood.scaleId === 'major:5' ? 'minor' : 'major', mood: mood.id, bpm: built.bpm, scaleId: built.scaleId, style, chords, melody, label: `${mood.label} · ${bars} bars`, play: body.play !== false })
        return {
          sent: true,
          section: { label: `${mood.label}, ${bars} bars`, root, mode: mood.scaleId === 'major:5' ? 'minor' : 'major', bpm: built.bpm, style, chords },
          melody,
        }
      },
    },
    {
      description:
        'Whether the Unison MIDI chord pack is indexed, and where it is: the folder, how many files, how many per key and per category. Answers `configured: false` when no folder is set.',
      parameters: OBJECT({}),
      run: async () => pack.status(),
    },
    {
      description:
        'Find chords or progressions in the Unison MIDI chord pack, by key, degree, shape or name. Numbers are 1 = C … 12 = B. `numbers` matches the exact pitch-class set; `has` matches any entry containing all of them; `transposeTo` returns the hits as they would sound in another key.',
      parameters: OBJECT({
        key: number('The key folder to search: 1 = C major … 12 = B major.'),
        mode: { type: 'string', enum: ['major', 'minor'], description: 'The major or minor side of the key folder.' },
        degree: text('A Roman numeral, e.g. "V" or "ii".'),
        numbers: { type: 'array', items: { type: 'number', minimum: 1, maximum: 12 }, description: 'The exact pitch classes, e.g. [1,5,8,12].' },
        has: { type: 'array', items: { type: 'number', minimum: 1, maximum: 12 }, description: 'Entries containing all of these.' },
        q: text('Text in the file name, e.g. "Bb7".'),
        transposeTo: number('Return each hit moved to this key.'),
        limit: { type: 'number', description: 'How many entries at most (default 40).' },
      }),
      run: async (input) => {
        const body = (input ?? {}) as Record<string, unknown>
        const toNumbers = (value: unknown): number[] | undefined => {
          const read = readNumbers(value)
          return read === null ? undefined : read
        }
        const found = await pack.search({
          key: body.key === undefined ? undefined : rootOf(body.key),
          mode: body.mode === 'minor' ? 'minor' : body.mode === 'major' ? 'major' : undefined,
          degree: typeof body.degree === 'string' ? body.degree : undefined,
          numbers: toNumbers(body.numbers),
          has: toNumbers(body.has),
          q: typeof body.q === 'string' ? body.q : undefined,
          transposeTo: body.transposeTo === undefined ? undefined : rootOf(body.transposeTo),
          limit: typeof body.limit === 'number' ? Math.min(Math.max(1, body.limit), 200) : 40,
        })
        return {
          total: found.total,
          entries: found.entries.map((e) => ({
            file: e.id,
            degree: e.degree,
            name: e.symbol,
            chord: e.name,
            key: e.key,
            numbers: e.numbers,
            relative: e.relative,
          })),
        }
      },
    },
  ]
}

/** The plugin: mount it after `harmony` and `pack`. Without a `tools` registry (the app's own server) it contributes nothing. */
export const name = 'composer-tools'
export const inject = ['harmony', 'pack', 'composer'] as const
export function apply(ctx: Context): void {
  ctx.inject(['tools'], (inner) => {
    inner.effect(() => {
      const removers = composerTools(inner).map((tool, index) =>
        inner.tools.register(TOOL_NAMES[index] ?? `composer_tool_${index}`, tool),
      )
      return () => {
        for (const remove of removers) remove()
      }
    }, 'composer-tools: the tools in the registry')
  })
}

/** The names, in the same order as {@link composerTools}. */
export const TOOL_NAMES = [
  'composer_key',
  'composer_scales_for',
  'composer_chord',
  'composer_identify',
  'composer_keys',
  'composer_set_progression',
  'composer_apply_mood',
  'composer_sketch',
  'pack_status',
  'pack_find',
] as const
