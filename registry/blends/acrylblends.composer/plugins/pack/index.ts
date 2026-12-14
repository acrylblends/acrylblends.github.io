/**
 * `ctx.pack`: the Unison MIDI chord pack, indexed in the 1–12 number system.
 *
 * The folder is chosen once (a folder path, kept in the app's home) and read on first use: every `.mid` file becomes
 * a chord (or a progression) with its pitch classes as numbers, its key from its folder, and the same set written
 * relative to the key, so the twelve copies of a shape coincide and any shape moves to any key by addition.
 *
 * Nothing is copied out of the pack: a file is served from where it sits, read-only.
 */
import { readFile, stat, writeFile, rename } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { createRequire } from 'node:module'
// `@tonejs/midi` is CommonJS: read it through require so the named class is there under Node's ESM interop.
const { Midi } = createRequire(import.meta.url)('@tonejs/midi') as typeof import('@tonejs/midi')
import type {} from '@acryldev/instance'
import { type Context, Service } from '@deepseek-ai/cordis'
import type {} from '../harmony/index.ts'
import { type N } from '../harmony/engine.ts'
import { type PackCategory, type PackEntry, type PackIndex, scanPack, writeIndex } from './scan.ts'
import { packApi } from './routes.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    pack: Pack
  }
}

export interface PackConfig {
  /** The folder to index; `ACRYL_COMPOSER_PACK` and the app's saved choice are used when it is absent. */
  readonly root?: string
}

export interface PackQuery {
  readonly key?: number
  readonly mode?: 'major' | 'minor'
  readonly category?: PackCategory
  readonly kind?: 'chord' | 'progression' | 'collection'
  readonly degree?: string
  /** Entries whose pitch classes are exactly these numbers. */
  readonly numbers?: readonly number[]
  /** Entries that contain all of these numbers. */
  readonly has?: readonly number[]
  /** Text in the file's name. */
  readonly q?: string
  /** Return the entries moved to this key: a shape in key 1 shown as it sounds in key 4. */
  readonly transposeTo?: number
  readonly limit?: number
}

export interface PackStatus {
  readonly root: string
  readonly configured: boolean
  readonly count: number
  readonly builtAt: string | null
  readonly keys: PackIndex['keys']
  readonly categories: PackIndex['categories']
}

const SHAPE_CACHE = 'pack-index.json'
const CHOICE = 'pack.config.json'

/** A list of numbers from a query string (`1,5,8,11` or `1 5 8 11`); `undefined` when any is not 1–12. */
export function numbersOf(value: string | undefined): N[] | undefined {
  if (value === undefined || value.trim() === '') return undefined
  const out: N[] = []
  for (const part of value.split(/[,\s]+/).filter(Boolean)) {
    const n = Number(part)
    if (!Number.isInteger(n) || n < 1 || n > 12) return undefined
    out.push(n)
  }
  return out
}

export class Pack extends Service {
  private readonly home: string
  private folder: string
  private loaded: PackIndex | null = null
  private loading: Promise<PackIndex> | null = null
  private ready: Promise<void> | null = null

  constructor(ctx: Context, config: PackConfig = {}) {
    super(ctx, 'pack')
    this.home = ctx.appInstance.home
    this.folder = config.root ?? process.env.ACRYL_COMPOSER_PACK ?? ''
  }

  /** Where the pack is, and whether anything is indexed yet. */
  get root(): string {
    return this.folder
  }

  async status(): Promise<PackStatus> {
    await this.prepare()
    const index = this.folder === '' ? null : await this.cached()
    return {
      root: this.folder,
      configured: this.folder !== '',
      count: index?.count ?? 0,
      builtAt: index?.builtAt ?? null,
      keys: index?.keys ?? [],
      categories: index?.categories ?? [],
    }
  }

  /** Choose the folder; it must exist. The index is rebuilt by the next request that needs it. */
  async choose(root: string): Promise<PackStatus> {
    const path = resolve(root)
    const info = await stat(path).catch(() => null)
    if (info === null || !info.isDirectory()) throw new Error(`not a folder: ${path}`)
    this.folder = path
    this.loaded = null
    this.loading = null
    const temporary = join(this.home, `${CHOICE}.${process.pid}.tmp`)
    await writeFile(temporary, JSON.stringify({ root: path }))
    await rename(temporary, join(this.home, CHOICE))
    return this.status()
  }

  /** Read the saved choice once, before the first question about the pack. */
  private async prepare(): Promise<void> {
    this.ready ??= this.remember()
    await this.ready
  }

  /** Read the saved choice once, when no folder was configured and nothing was remembered. */
  private async remember(): Promise<void> {
    if (this.folder !== '') return
    const saved = await readFile(join(this.home, CHOICE), 'utf8').catch(() => null)
    if (saved === null) return
    const parsed = JSON.parse(saved) as { root?: unknown }
    if (typeof parsed.root === 'string') this.folder = parsed.root
  }

  /** The index now, building it on first use (a few seconds for the whole pack). */
  async index(refresh = false): Promise<PackIndex> {
    await this.prepare()
    if (this.folder === '') throw new Error('no chord pack folder is set')
    if (refresh) {
      this.loaded = null
      this.loading = null
    }
    if (this.loaded !== null) return this.loaded
    this.loading ??= this.build()
    return this.loading
  }

  private async cached(): Promise<PackIndex | null> {
    if (this.loaded !== null) return this.loaded
    try {
      const raw = await readFile(join(this.home, SHAPE_CACHE), 'utf8')
      const parsed = JSON.parse(raw) as PackIndex
      if (parsed.root === this.folder) {
        this.loaded = parsed
        return parsed
      }
    } catch {
      // No cache, or one from another folder: the next call builds a fresh index.
    }
    return null
  }

  private async build(): Promise<PackIndex> {
    const cached = await this.cached()
    if (cached !== null) return cached
    const index = await scanPack(this.folder, this.ctx.harmony)
    await writeIndex(join(this.home, SHAPE_CACHE), index)
    this.loaded = index
    this.loading = null
    return index
  }

  /** The entries that match, and how many matched before the limit. */
  async search(query: PackQuery = {}): Promise<{ total: number; entries: PackEntry[] }> {
    const index = await this.index()
    const wanted = query.numbers === undefined ? undefined : [...query.numbers].map((n) => ((n - 1) % 12 + 12) % 12).sort((a, b) => a - b).join(',')
    const has = query.has?.map((n) => ((n - 1) % 12 + 12) % 12) ?? []
    const q = query.q?.toLowerCase().trim()
    const hits: PackEntry[] = []
    for (const entry of index.entries) {
      if (query.key !== undefined && entry.key !== query.key) continue
      if (query.mode !== undefined && entry.mode !== query.mode) continue
      if (query.category !== undefined && entry.category !== query.category) continue
      if (query.kind !== undefined && entry.kind !== query.kind) continue
      if (query.degree !== undefined && (entry.degree ?? '').toLowerCase() !== query.degree.toLowerCase()) continue
      const pcs = entry.numbers.map((n) => ((n - 1) % 12 + 12) % 12)
      if (wanted !== undefined && [...new Set(pcs)].sort((a, b) => a - b).join(',') !== wanted) continue
      if (has.length > 0 && !has.every((n) => pcs.includes(n))) continue
      if (q !== undefined && q !== '' && !`${entry.symbol} ${entry.name ?? ''}`.toLowerCase().includes(q)) continue
      hits.push(entry)
    }
    const limited = query.limit ?? 200
    const entries = hits.slice(0, limited).map((entry) => (query.transposeTo === undefined ? entry : moved(entry, query.transposeTo)))
    return { total: hits.length, entries }
  }

  async entry(id: string): Promise<PackEntry | undefined> {
    const index = await this.index()
    return index.entries.find((e) => e.id === id)
  }

  /** The `.mid` file of an entry, read-only, inside the pack folder. */
  async file(id: string): Promise<{ path: string; bytes: Buffer } | null> {
    const path = this.pathOf(id)
    if (path === null) return null
    const bytes = await readFile(path).catch(() => null)
    return bytes === null ? null : { path, bytes }
  }

  /** An entry's notes as a timeline a page can play: `{ midi, time, duration, velocity }`. */
  async notes(id: string): Promise<{ midi: number; time: number; duration: number; velocity: number }[] | null> {
    const file = await this.file(id)
    if (file === null) return null
    const midi = new Midi(file.bytes)
    const notes: { midi: number; time: number; duration: number; velocity: number }[] = []
    for (const track of midi.tracks) {
      for (const note of track.notes) notes.push({ midi: note.midi, time: note.time, duration: note.duration, velocity: note.velocity })
    }
    return notes.sort((a, b) => a.time - b.time || a.midi - b.midi)
  }

  /** The absolute path of an entry, or `null` when the id would leave the pack folder. */
  pathOf(id: string): string | null {
    if (this.folder === '' || !/\.(mid|midi)$/i.test(id)) return null
    const path = resolve(join(this.folder, id))
    const inside = path === this.folder || path.startsWith(this.folder.endsWith(sep) ? this.folder : this.folder + sep)
    return inside ? path : null
  }
}

/** An entry as it sounds in another key: the same shape, moved by addition. */
function moved(entry: PackEntry, key: number): PackEntry {
  const shift = ((key - entry.key) % 12 + 12) % 12
  const move = (n: number): N => ((n - 1 + shift) % 12) + 1
  return { ...entry, key: move(entry.key), numbers: entry.numbers.map(move), relKey: entry.relKey }
}

/** The plugin: mount it after `harmony` and `appInstance`. */
export const name = 'pack'
export const inject = ['appInstance', 'harmony', 'router'] as const
export function apply(ctx: Context, config: PackConfig = {}): void {
  const pack = new Pack(ctx, config)
  ctx.router.route('/pack', packApi(pack))
}
