/**
 * The harmony API (`/harmony`): the number system as JSON, for a page, an agent tool or a test.
 *
 * Every answer is in numbers (1 = C … 12 = B); letter names are a display field (`name`) and are always sharp, so
 * there is exactly one spelling of every pitch. Query parameters are numbers, not note names.
 */
import { Acryl } from '@acryldev/blends'
import { analyze, chordsOf, type N, SCALES, scaleFamilies, toNumber } from './engine.ts'
import { parseChart, playOrder } from './chart.ts'
import { type Harmony, INTERVAL_NAMES } from './index.ts'

/** A number from a query string, or `undefined` when it is not one of 1–12. */
function num(value: string | undefined): N | undefined {
  if (value === undefined) return undefined
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : undefined
}

/** `3,6,9,11` (or `3 6 9 11`) as numbers; `null` when one of them is not a pitch. */
function nums(value: string | undefined): N[] | null {
  if (value === undefined || value.trim() === '') return null
  const parts = value.split(/[,\s]+/).filter(Boolean)
  const out: N[] = []
  for (const part of parts) {
    const asNumber = num(part)
    if (asNumber !== undefined) {
      out.push(asNumber)
      continue
    }
    const fromName = toNumber(part)
    if (fromName === null) return null
    out.push(fromName)
  }
  return out
}

const bad = (c: { json: (body: unknown, status?: number) => Response }, message: string) => c.json({ error: message }, 400)

export function harmonyApi(harmony: Harmony): Acryl {
  return new Acryl()
    .get('/scales', (c) =>
      c.json({
        scales: SCALES.map((s) => ({
          id: s.id,
          name: s.name,
          family: s.family,
          rotation: s.rotation,
          intervals: s.intervals,
          pattern: s.intervals.map((v, i) => {
            const d = (i + 1 < s.intervals.length ? s.intervals[i + 1] : 12) - (v ?? 0)
            return d === 1 ? 'S' : d === 2 ? 'T' : d === 3 ? 'A' : String(d)
          }),
        })),
      }),
    )
    .get('/scale', (c) => {
      const root = num(c.req.query('root')) ?? 1
      const id = c.req.query('id') ?? 'major:0'
      if (!SCALES.some((s) => s.id === id)) return bad(c, `unknown scale id: ${id}`)
      const view = harmony.view(root, id)
      return c.json({
        root: view.root,
        id: view.scale.id,
        name: view.scale.name,
        numbers: view.numbers,
        shape: view.shape,
        positions: view.positions,
        pattern: view.pattern,
        parent: view.parent === null ? null : { root: view.parent.root, id: view.parent.scale.id, label: view.parent.label },
      })
    })
    .get('/key', (c) => {
      const root = num(c.req.query('root')) ?? 1
      const mode = c.req.query('mode') === 'minor' ? 'minor' : 'major'
      const id = c.req.query('id') ?? undefined
      if (id !== undefined && !SCALES.some((s) => s.id === id)) return bad(c, `unknown scale id: ${id}`)
      const key = harmony.key(root, mode, id)
      const stackQuery = c.req.query('stack')
      const stack = stackQuery === 'fourths' || stackQuery === 'seconds' ? stackQuery : 'thirds'
      const size = Math.max(3, Math.min(5, Number(c.req.query('size')) || (stack === 'thirds' ? 4 : 3)))
      const chord = (row: (typeof key)['triads'][number]) => ({
        degree: row.degree + 1,
        roman: row.roman,
        root: row.root,
        name: row.symbol,
        numbers: row.numbers,
        relative: row.relative,
        function: row.function,
      })
      return c.json({
        root: key.root,
        scale: { id: key.scale.scale.id, name: key.scale.scale.name },
        numbers: key.scale.numbers,
        shape: key.scale.shape,
        positions: key.scale.positions,
        pattern: key.scale.pattern,
        parent: key.scale.parent === null ? null : { root: key.scale.parent.root, id: key.scale.parent.scale.id, label: key.scale.parent.label },
        relative: key.relative,
        neighbours: key.neighbours,
        circle: key.circle,
        triads: key.triads.map(chord),
        sevenths: key.sevenths.map(chord),
        stack: { stack, size },
        stacked: chordsOf(key.root, key.scale.scale.id, { stack, size }).map(chord),
        modes: key.modes.map((m) => ({
          roman: m.roman,
          root: m.root,
          name: m.scale.name,
          parent: m.parent === null ? null : { root: m.parent.root, label: m.parent.label },
        })),
      })
    })
    .get('/scales-for', (c) => {
      const wanted = nums(c.req.query('numbers'))
      if (wanted === null) return bad(c, 'numbers must be 1–12 values, e.g. numbers=1,5,8,12')
      const sameRoot = num(c.req.query('root'))
      const matches = harmony.scalesFor(wanted, sameRoot === undefined ? {} : { sameRoot })
      return c.json({
        numbers: wanted,
        scales: matches.map((m) => ({
          root: m.root,
          name: m.scale.name,
          id: m.scale.id,
          parent: m.parent === null ? null : { root: m.parent.root, label: m.parent.label },
        })),
      })
    })
    .get('/chord', (c) => {
      const symbol = c.req.query('symbol')
      if (symbol === undefined || symbol.trim() === '') return bad(c, 'symbol is required, e.g. symbol=Bb7')
      const chord = harmony.chord(symbol)
      if (chord === null) return c.json({ symbol, error: 'not a chord the app can read' }, 404)
      return c.json({
        symbol,
        name: chord.symbol,
        root: chord.root,
        numbers: chord.numbers,
        relative: chord.relative,
        intervals: chord.intervals,
      })
    })
    .get('/identify', (c) => {
      const wanted = nums(c.req.query('numbers'))
      if (wanted === null) return bad(c, 'numbers must be 1–12 values, e.g. numbers=1,5,8,12')
      return c.json({
        numbers: wanted,
        chords: harmony.identify(wanted),
        keys: harmony.keysFor(wanted),
      })
    })
    .get('/keys', (c) => {
      const chords = c.req.query('chords')
      if (chords !== undefined && chords.trim() !== '') {
        const symbols = chords.split(/[,|]+/).map((symbol) => symbol.trim()).filter(Boolean)
        if (symbols.length === 0) return bad(c, 'chords must be comma-separated symbols, e.g. chords=C,Am,F,G')
        return c.json({ chords: symbols, keys: harmony.keysForChords(symbols) })
      }
      const wanted = nums(c.req.query('numbers'))
      if (wanted === null) return bad(c, 'give numbers (1–12) or chords (symbols)')
      return c.json({ numbers: wanted, keys: harmony.keysFor(wanted) })
    })
    .post('/chart', async (c) => {
      const body = (await c.req.json().catch(() => ({}))) as { chart?: unknown }
      const parsed = parseChart(typeof body.chart === 'string' ? body.chart : '')
      return c.json({
        bars: parsed.bars,
        order: playOrder(parsed).map((bar) => ({ text: bar.text, ending: bar.ending ?? null, numbers: bar.chords[0]?.numbers ?? [] })),
        sections: parsed.sections.map((section) => ({
          label: section.label,
          bars: section.bars.map((bar) => ({
            text: bar.text,
            repeat: bar.repeat,
            ending: bar.ending ?? null,
            directive: bar.directive ?? null,
            chords: bar.chords.map((chord) => ({ symbol: chord.symbol, numbers: chord.numbers })),
          })),
        })),
      })
    })
    .get('/families', (c) =>
      c.json({
        families: scaleFamilies().map((family) => ({
          family: family.family,
          label: family.label,
          modes: family.modes.map((mode) => ({ id: mode.id, name: mode.name, rotation: mode.rotation, intervals: mode.intervals })),
        })),
      }),
    )
    .get('/analyze', (c) => {
      const symbol = c.req.query('symbol') ?? ''
      const keyRoot = (Number(c.req.query('root')) || 1) as N
      const keyMode = c.req.query('mode') === 'minor' ? 'minor' : 'major'
      const result = analyze(symbol, keyRoot, keyMode)
      if (result === null) return bad(c, `not a chord: ${symbol}`)
      return c.json(result)
    })
    .get('/circle', (c) => {
      const root = num(c.req.query('root')) ?? 1
      return c.json({ root, circle: harmony.circle(root) })
    })
    .get('/interval', (c) => {
      const a = num(c.req.query('a'))
      const b = num(c.req.query('b'))
      if (a === undefined || b === undefined) return bad(c, 'a and b are numbers 1–12')
      const result = harmony.between(a, b)
      return c.json({ a, b, ...result, names: INTERVAL_NAMES[result.semitones] ?? '?' })
    })
}

