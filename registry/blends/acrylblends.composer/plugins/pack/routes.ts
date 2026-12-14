/**
 * The pack API (`/pack`): status, choosing the folder, scanning, searching, and the `.mid` itself.
 *
 * Searching is in numbers, not note names: `?numbers=1,5,8,12` is a major seventh chord, and `?transposeTo=4` asks
 * for every hit as it would sound in key 4.
 */
import { Acryl } from '@acryldev/blends'
import type { N } from '../harmony/engine.ts'
import type { Pack, PackQuery } from './index.ts'
import type { PackCategory } from './scan.ts'

/** `1,5,8,11` as numbers; `undefined` when a value is not 1–12. */
function numbersOf(value: string | undefined): N[] | undefined {
  if (value === undefined || value.trim() === '') return undefined
  const out: N[] = []
  for (const part of value.split(/[,\s]+/).filter(Boolean)) {
    const n = Number(part)
    if (!Number.isInteger(n) || n < 1 || n > 12) return undefined
    out.push(n)
  }
  return out
}

const oneOf = <T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined =>
  value !== undefined && (allowed as readonly string[]).includes(value) ? (value as T) : undefined

export function packApi(pack: Pack): Acryl {
  return new Acryl()
    .get('/status', async (c) => c.json(await pack.status()))
    .post('/root', async (c) => {
      const body = (await c.req.json().catch(() => ({}))) as { root?: unknown }
      if (typeof body.root !== 'string' || body.root.trim() === '') return c.json({ error: 'root must be a folder path' }, 400)
      try {
        return c.json({ ok: true, ...(await pack.choose(body.root)) })
      } catch (error) {
        return c.json({ error: error instanceof Error ? error.message : 'cannot read that folder' }, 400)
      }
    })
    .post('/scan', async (c) => {
      try {
        const index = await pack.index(true)
        return c.json({ ok: true, count: index.count, builtAt: index.builtAt, keys: index.keys, categories: index.categories })
      } catch (error) {
        return c.json({ error: error instanceof Error ? error.message : 'cannot scan' }, 400)
      }
    })
    .get('/search', async (c) => {
      const q = c.req.query('q')
      const numbers = numbersOf(c.req.query('numbers'))
      const has = numbersOf(c.req.query('has'))
      const transposeTo = c.req.query('transposeTo')
      const limit = Number(c.req.query('limit') ?? '200')
      const query: PackQuery = {
        key: c.req.query('key') === undefined ? undefined : Number(c.req.query('key')),
        mode: oneOf(c.req.query('mode'), ['major', 'minor'] as const),
        category: oneOf(c.req.query('category'), ['triads', 'extended', 'borrowed', 'progressions', 'other'] as const),
        kind: oneOf(c.req.query('kind'), ['chord', 'progression', 'collection'] as const),
        degree: c.req.query('degree'),
        numbers,
        has,
        q,
        transposeTo: transposeTo === undefined ? undefined : Number(transposeTo),
        limit: Number.isFinite(limit) && limit > 0 ? Math.min(limit, 1000) : 200,
      }
      try {
        const { total, entries } = await pack.search(query)
        return c.json({ total, count: entries.length, entries })
      } catch (error) {
        return c.json({ error: error instanceof Error ? error.message : 'no index', configured: false }, 409)
      }
    })
    // An id is a path inside the pack, so it travels as a query value: `/pack/entry?id=…`, not a route segment.
    .get('/entry', async (c) => {
      const id = c.req.query('id')
      if (id === undefined) return c.json({ error: 'id is required' }, 400)
      const entry = await pack.entry(id).catch(() => undefined)
      return entry === undefined ? c.json({ error: 'no such entry' }, 404) : c.json(entry)
    })
    .get('/notes', async (c) => {
      const id = c.req.query('id')
      if (id === undefined) return c.json({ error: 'id is required' }, 400)
      const notes = await pack.notes(id).catch(() => null)
      return notes === null ? c.json({ error: 'no such entry' }, 404) : c.json({ notes })
    })
    .get('/file', async (c) => {
      const id = c.req.query('id')
      if (id === undefined) return c.json({ error: 'id is required' }, 400)
      const file = await pack.file(id).catch(() => null)
      if (file === null) return c.json({ error: 'no such entry' }, 404)
      return c.body(file.bytes as never, 200, {
        'content-type': 'audio/midi',
        'content-disposition': `inline; filename="${file.path.split('/').pop() ?? 'chord.mid'}"`,
      })
    })
}
