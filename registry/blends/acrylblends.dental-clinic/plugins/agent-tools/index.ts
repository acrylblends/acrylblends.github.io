/**
 * The app's tools for agents: the frame and box agent read the site and propose content or settings changes; a person approves them in
 * /admin/vorschlaege before anything is public.
 *
 * Two faces over the same operations:
 * - HTTP operations under /operations/<name> (declared in blend.yaml spec.offers.operations with their /app paths), which a WebBoxes box
 *   agent calls through app_actions and app_do.
 * - DSH tools registered in the frame chat's `tools` registry when it exists (ctx.inject, so the app runs fine without it).
 */
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import { Acryl, type Context as RouteContext } from '@acryldev/blends'
import { getConnInfo } from '@acryldev/blends/conninfo'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type {} from '@acryldev/blends/cordis/db'
import type { Db } from '@acryldev/blends/db'
import type {} from '../content/index.ts'
import type { ContentService } from '../content/index.ts'
import type {} from '../practice/index.ts'
import type { PracticeInfo, PracticeService } from '../practice/index.ts'
import { verifyCall } from './call-signature.ts'

const PRACTICE_FIELDS = [
  'name', 'legalName', 'owner', 'street', 'zip', 'city', 'country', 'phone', 'emergencyPhone', 'emergencyService',
  'email', 'website', 'uid', 'professionalTitle', 'chamber', 'professionalLaw', 'supervisoryAuthority', 'mapLat', 'mapLng',
] as const
const BOOKING_FIELDS = ['leadTimeMinutes', 'maxDaysAhead', 'slotStepMinutes', 'autoAccept', 'holdHours', 'reminderDaysBefore'] as const
/** How many proposals may wait for review at once; a full queue refuses new proposals until someone approves or rejects. */
export const MAX_PENDING_PROPOSALS = 50
/** The largest value a content proposal may carry (characters). */
export const MAX_CONTENT_VALUE = 20_000
const MAX_BODY_BYTES = 64_000

export interface AgentToolsDeps {
  readonly content: ContentService
  readonly practice: PracticeService
  readonly db: Db
}

const output = {
  schema: { type: 'string' as const },
  render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }],
}

interface ProposalRow {
  id: string
  kind: string
  target: string
  locale: string
  old_value: string | null
  new_value: string
  reason: string
  status: string
  created_at: string
  decided_at: string | null
  decided_by: string | null
}

export class ToolInputError extends Error {
  override name = 'ToolInputError'
}

export interface SiteOperations {
  overview(): Promise<Record<string, unknown>>
  getContent(args: Record<string, unknown>): Promise<unknown>
  proposeContentChange(args: Record<string, unknown>): Promise<{ ok: true; id: string; status: 'pending'; note: string }>
  proposeSettingsChange(args: Record<string, unknown>): Promise<{ ok: true; id: string; status: 'pending'; note: string }>
  listProposals(args: Record<string, unknown>): Promise<unknown>
}

/** The operations both faces share, built from the app's services so the plugin and the tests use the same code. */
export function buildOperations(deps: AgentToolsDeps): SiteOperations {
  const { content, practice, db } = deps
  const now = (): string => new Date().toISOString()

  const insertProposal = async (row: { id: string; kind: string; target: string; locale: string; oldValue: string; value: string; reason: string }): Promise<void> => {
    await db.transaction(async (tx) => {
      const pending = await tx.get<{ count: number }>(`SELECT COUNT(*) AS count FROM proposals WHERE status = 'pending'`)
      if ((pending?.count ?? 0) >= MAX_PENDING_PROPOSALS)
        throw new ToolInputError(`There are already ${String(MAX_PENDING_PROPOSALS)} pending proposals waiting for review; approve or reject some before proposing more.`)
      await tx.run(
        `INSERT INTO proposals (id, kind, target, locale, old_value, new_value, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        row.id,
        row.kind,
        row.target,
        row.locale,
        row.oldValue,
        row.value,
        row.reason,
        now(),
      )
    })
  }

  return {
    async overview() {
      const [info, catalog, treatments, booking, hero, open] = await Promise.all([
        practice.info(),
        content.catalog(),
        practice.treatments(),
        practice.bookingSettings(),
        practice.hero(),
        db.get<{ count: number }>(`SELECT COUNT(*) AS count FROM proposals WHERE status = 'pending'`),
      ])
      const groups: Record<string, number> = {}
      for (const entry of catalog) groups[entry.group] = (groups[entry.group] ?? 0) + 1
      return {
        practice: { name: info.name, city: info.city, phone: info.phone, email: info.email, website: info.website },
        contentGroups: groups,
        treatments: treatments.map((item) => ({
          id: item.id,
          slug: item.slug,
          nameDe: item.nameDe,
          nameEn: item.nameEn,
          durationMin: item.durationMin,
          bookableOnline: item.bookableOnline,
          emergency: item.emergency,
          active: item.active,
        })),
        booking: {
          leadTimeMinutes: booking.leadTimeMinutes,
          maxDaysAhead: booking.maxDaysAhead,
          slotStepMinutes: booking.slotStepMinutes,
          autoAccept: booking.autoAccept,
          holdHours: booking.holdHours,
          reminderDaysBefore: booking.reminderDaysBefore,
        },
        hero: { kind: hero.kind, youtubeUrl: hero.youtubeUrl, file: hero.file, startSeconds: hero.startSeconds, loop: hero.loop },
        pendingProposals: open?.count ?? 0,
      }
    },

    async getContent(args) {
      const catalog = await content.catalog()
      const key = typeof args.key === 'string' ? args.key.trim() : ''
      const group = typeof args.group === 'string' ? args.group.trim() : ''
      const locale = args.locale === 'de' || args.locale === 'en' ? args.locale : ''
      if (key !== '') {
        const entry = catalog.find((item) => item.key === key)
        if (entry === undefined) throw new ToolInputError(`Unknown content key "${key}". Call site.get_content with no arguments for the groups, or with a group.`)
        return locale === 'de' ? { key, locale: 'de', value: entry.de } : locale === 'en' ? { key, locale: 'en', value: entry.en } : { key, label: entry.label, group: entry.group, de: entry.de, en: entry.en }
      }
      if (group !== '') {
        const entries = catalog.filter((item) => item.group === group)
        if (entries.length === 0) throw new ToolInputError(`Unknown content group "${group}". Use one of: ${[...new Set(catalog.map((item) => item.group))].join(', ')}.`)
        return entries.map((entry) => (locale === 'de' ? { key: entry.key, label: entry.label, value: entry.de } : locale === 'en' ? { key: entry.key, label: entry.label, value: entry.en } : { key: entry.key, label: entry.label, de: entry.de, en: entry.en }))
      }
      const groups = [...new Set(catalog.map((item) => item.group))]
      return { groups: groups.map((name) => ({ group: name, keys: catalog.filter((item) => item.group === name).map((item) => item.key) })) }
    },

    async proposeContentChange(args) {
      const key = typeof args.key === 'string' ? args.key.trim() : ''
      const locale = args.locale === 'de' || args.locale === 'en' ? args.locale : undefined
      const value = typeof args.value === 'string' ? args.value : undefined
      const reason = typeof args.reason === 'string' ? args.reason.trim().slice(0, 500) : ''
      if (key === '') throw new ToolInputError('key is required.')
      if (locale === undefined) throw new ToolInputError('locale must be de or en.')
      if (value === undefined) throw new ToolInputError('value must be a string.')
      if (value.length > MAX_CONTENT_VALUE) throw new ToolInputError(`value is longer than ${String(MAX_CONTENT_VALUE)} characters.`)
      const catalog = await content.catalog()
      const entry = catalog.find((item) => item.key === key)
      if (entry === undefined) throw new ToolInputError(`Unknown content key "${key}". Call site.get_content to list valid keys.`)
      const oldValue = locale === 'de' ? entry.de : entry.en
      const id = randomUUID()
      await insertProposal({ id, kind: 'content', target: key, locale, oldValue, value, reason })
      return { ok: true, id, status: 'pending', note: 'A person must approve this proposal in /admin/vorschlaege before it is public.' }
    },

    async proposeSettingsChange(args) {
      const target = typeof args.target === 'string' ? args.target.trim() : ''
      const value = typeof args.value === 'string' ? args.value.trim() : undefined
      const reason = typeof args.reason === 'string' ? args.reason.trim().slice(0, 500) : ''
      if (target === '') throw new ToolInputError('target is required.')
      if (value === undefined) throw new ToolInputError('value must be a string.')
      if (value.length > 300) throw new ToolInputError('value is longer than 300 characters.')
      let oldValue: string
      if (target.startsWith('practice.')) {
        const field = target.slice('practice.'.length)
        if (!(PRACTICE_FIELDS as readonly string[]).includes(field)) throw new ToolInputError(`Unknown practice setting "${field}". Allowed fields: ${PRACTICE_FIELDS.join(', ')}.`)
        const info = await practice.info()
        oldValue = String(info[field as keyof PracticeInfo] ?? '')
      } else if (target.startsWith('booking.')) {
        const field = target.slice('booking.'.length)
        if (!(BOOKING_FIELDS as readonly string[]).includes(field)) throw new ToolInputError(`Unknown booking setting "${field}". Allowed fields: ${BOOKING_FIELDS.join(', ')}.`)
        const settings = await practice.bookingSettings()
        oldValue = String(settings[field as keyof typeof settings] ?? '')
      } else {
        throw new ToolInputError('target must start with practice. or booking.')
      }
      const id = randomUUID()
      await insertProposal({ id, kind: 'setting', target, locale: '', oldValue, value, reason })
      return { ok: true, id, status: 'pending', note: 'A person must approve this proposal in /admin/vorschlaege before it takes effect.' }
    },

    async listProposals(args) {
      const status = args.status === 'approved' || args.status === 'rejected' || args.status === 'all' ? args.status : 'pending'
      const rows = status === 'all'
        ? await db.all<ProposalRow>('SELECT * FROM proposals ORDER BY created_at DESC')
        : await db.all<ProposalRow>('SELECT * FROM proposals WHERE status = ? ORDER BY created_at DESC', status)
      return rows.map((row) => ({ id: row.id, kind: row.kind, target: row.target, locale: row.locale, oldValue: row.old_value, newValue: row.new_value, reason: row.reason, status: row.status, createdAt: row.created_at }))
    },
  }
}

/** The DSH tools for the frame chat, built from the same operations (for tests and the plugin's tools face). */
export function buildAgentTools(deps: AgentToolsDeps) {
  const ops = buildOperations(deps)
  return [
    defineTool({
      name: 'site_overview',
      description:
        'Overview of this dental practice website: practice facts, content groups, treatments with durations, booking rules, hero video source and the number of open proposals. Read-only.',
      parameters: {},
      output,
      async execute() {
        return JSON.stringify(await ops.overview())
      },
    }),
    defineTool({
      name: 'site_get_content',
      description:
        'Read published website texts. Pass key (one text, both languages), group (every text of a page/section, e.g. "Startseite", "Leistungen", "Termin buchen", "Rechtliches"), or neither to list the groups.',
      parameters: {
        key: { type: 'string', description: 'The content key, for example home.hero.title.' },
        group: { type: 'string', description: 'The content group (page or section), for example Startseite.' },
        locale: { type: 'string', description: 'de or en; omit for both.' },
      },
      output,
      async execute(args) {
        return JSON.stringify(await ops.getContent(args as Record<string, unknown>))
      },
    }),
    defineTool({
      name: 'site_propose_content_change',
      description:
        'Propose changing one published website text. Nothing changes publicly until a person approves the proposal in the admin (/admin/vorschlaege). Give the key, locale (de or en), the new text and a short reason.',
      parameters: {
        key: { type: 'string', required: true, description: 'The content key, for example home.hero.title.' },
        locale: { type: 'string', required: true, description: 'de or en.' },
        value: { type: 'string', required: true, description: 'The proposed new text (at most 20000 characters).' },
        reason: { type: 'string', description: 'Why the change is suggested.' },
      },
      output,
      async execute(args) {
        return JSON.stringify(await ops.proposeContentChange(args as Record<string, unknown>))
      },
    }),
    defineTool({
      name: 'site_propose_settings_change',
      description:
        'Propose changing one practice or booking setting. Target is practice.<field> (for example practice.phone, practice.street, practice.email) or booking.<field> (leadTimeMinutes, maxDaysAhead, slotStepMinutes, autoAccept, holdHours, reminderDaysBefore). Nothing changes until a person approves it in /admin/vorschlaege.',
      parameters: {
        target: { type: 'string', required: true, description: 'practice.<field> or booking.<field>.' },
        value: { type: 'string', required: true, description: 'The proposed value as text (numbers as digits, booleans as true or false).' },
        reason: { type: 'string', description: 'Why the change is suggested.' },
      },
      output,
      async execute(args) {
        return JSON.stringify(await ops.proposeSettingsChange(args as Record<string, unknown>))
      },
    }),
    defineTool({
      name: 'site_list_proposals',
      description: 'List content and settings proposals made through these tools: pending, approved, rejected or all (default pending).',
      parameters: {
        status: { type: 'string', description: 'pending (default), approved, rejected or all.' },
      },
      output,
      async execute(args) {
        return JSON.stringify(await ops.listProposals(args as Record<string, unknown>))
      },
    }),
  ]
}

/** Constant-time comparison of two strings, whatever their lengths. */
function safeEqual(left: string, right: string): boolean {
  const a = createHash('sha256').update(left, 'utf8').digest()
  const b = createHash('sha256').update(right, 'utf8').digest()
  return timingSafeEqual(a, b)
}

export interface OperationsCaller {
  readonly headers: Headers
  readonly remoteAddress?: string
  readonly env?: Readonly<Record<string, string | undefined>>
  readonly method?: string
  readonly path?: string
  readonly body?: string
  /** Unix seconds; defaults to the current time. */
  readonly now?: number
  /** Remembers accepted call ids inside the signature window (replay protection). */
  readonly seen?: { has(id: string): boolean; add(id: string): void }
}

export interface CallChecks {
  readonly secret: string
  readonly allowUnsigned?: boolean
}

/**
 * The broker call signature settings (WebBoxes spec 001 TD-013): the per-box WEBBOXES_WEBHOOK_SECRET signs every call the broker forwards.
 * WEBBOXES_ALLOW_UNSIGNED_CALLS=1 is the one-release compatibility flag for unsigned calls with the envelope headers only. Read per request,
 * never at module load. Without a secret nothing can be verified.
 */
export function callChecksFromEnv(env: Readonly<Record<string, string | undefined>> = process.env): CallChecks | undefined {
  const secret = (env.WEBBOXES_WEBHOOK_SECRET ?? '').trim()
  return secret === '' ? undefined : { secret, allowUnsigned: env.WEBBOXES_ALLOW_UNSIGNED_CALLS === '1' }
}

const isLoopbackAddress = (address: string | undefined): boolean =>
  address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1' || (address !== undefined && address.startsWith('127.'))
const isLoopbackHost = (host: string): boolean => /^(127\.|localhost(\b|:)|\[::1\](:|$)|::1(:|$))/i.test(host.trim())

/**
 * Who may call the operations.
 * - With DENTAL_OPERATIONS_TOKEN set: a matching bearer token (constant time), on a box or outside it.
 * - On a WebBoxes box: a direct loopback call to the app's own port (the box agent's app_do, which carries no signature; the public gate
 *   reaches the app with the public Host and a non-loopback peer), or a broker call whose signature verifies with WEBBOXES_WEBHOOK_SECRET
 *   (the signed string covers method, path, body hash and the envelope headers). With WEBBOXES_ALLOW_UNSIGNED_CALLS=1 an unsigned call is
 *   accepted only when all three signature headers are absent and the envelope carries an org; a partly present or wrong signature is
 *   always refused.
 * - Everything else is refused with one generic 401.
 */
export function operationsCallerAllowed(input: OperationsCaller): boolean {
  const env = input.env ?? process.env
  const expectedToken = (env.DENTAL_OPERATIONS_TOKEN ?? '').trim()
  if (expectedToken !== '') {
    const authorization = input.headers.get('authorization') ?? ''
    const presented = authorization.toLowerCase().startsWith('bearer ')
      ? authorization.slice(7).trim()
      : (input.headers.get('x-dental-operations-token') ?? '').trim()
    if (presented !== '' && safeEqual(presented, expectedToken)) return true
  }
  const inBox = (env.WEBBOXES_BROKER_URL ?? '').trim() !== '' || (env.WEBBOXES_BOX_TOKEN ?? '').trim() !== ''
  if (!inBox) return false
  if (isLoopbackAddress(input.remoteAddress) && isLoopbackHost(input.headers.get('host') ?? '')) return true
  const checks = callChecksFromEnv(env)
  if (checks === undefined) return false
  const headers: Record<string, string> = {}
  input.headers.forEach((value, key) => {
    headers[key] = value
  })
  const verified = verifyCall({
    secret: checks.secret,
    headers,
    method: input.method ?? 'POST',
    path: input.path ?? '',
    body: input.body ?? '',
    now: input.now ?? Math.floor(Date.now() / 1000),
    allowUnsigned: checks.allowUnsigned === true,
    ...(input.seen === undefined ? {} : { seen: input.seen }),
  })
  if (!verified.ok) return false
  // The compatibility path trusts the envelope headers as before, so it still needs the org an unsigned broker call carried; the public gate strips webboxes-* from visitors.
  if (verified.callId === undefined && verified.envelope.org.trim() === '') return false
  return true
}

/** The HTTP operations a WebBoxes box agent or the broker calls (declared in blend.yaml under spec.offers.operations). */
function operationsApp(ops: SiteOperations): Acryl {
  const app = new Acryl()
  const rawBodies = new WeakMap<Request, string>()
  // Call ids accepted inside the signature window, forgotten after it (replay protection).
  const acceptedCalls = new Map<string, number>()
  const seen = {
    has: (id: string) => acceptedCalls.has(id),
    add: (id: string) => {
      const now = Date.now()
      for (const [known, at] of acceptedCalls) if (now - at > 600_000) acceptedCalls.delete(known)
      acceptedCalls.set(id, now)
    },
  }
  const refuse = (c: RouteContext): Response => c.json({ error: 'Operations are not available to this caller.' }, 401)
  app.use(async (c, next) => {
    let raw = ''
    if (c.req.method === 'POST') {
      try {
        raw = await c.req.text()
      } catch {
        return refuse(c)
      }
      rawBodies.set(c.req.raw, raw)
    }
    if (
      !operationsCallerAllowed({
        headers: c.req.raw.headers,
        remoteAddress: getConnInfo(c).remote.address,
        method: c.req.method,
        path: new URL(c.req.url).pathname,
        body: raw,
        now: Math.floor(Date.now() / 1000),
        seen,
      })
    )
      return refuse(c)
    await next()
  })
  const handle = async (c: RouteContext, run: (body: Record<string, unknown>) => Promise<unknown>): Promise<Response> => {
    const raw = rawBodies.get(c.req.raw) ?? ''
    if (raw.length > MAX_BODY_BYTES) return c.json({ error: 'Send a JSON object body (at most 64000 characters).' }, 400)
    let body: Record<string, unknown>
    if (raw.trim() === '') body = {}
    else {
      try {
        const parsed: unknown = JSON.parse(raw)
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('not an object')
        body = parsed as Record<string, unknown>
      } catch {
        return c.json({ error: 'Send a JSON object body (at most 64000 characters).' }, 400)
      }
    }
    try {
      return c.json(await run(body), 200)
    } catch (error) {
      if (error instanceof ToolInputError) return c.json({ error: error.message }, 400)
      console.error('site operation failed:', error)
      return c.json({ error: 'Internal error.' }, 500)
    }
  }
  app
    .post('/site.overview', (c) => handle(c, () => ops.overview()))
    .post('/site.get_content', (c) => handle(c, (body) => ops.getContent(body)))
    .post('/site.propose_content_change', (c) => handle(c, (body) => ops.proposeContentChange(body)))
    .post('/site.propose_settings_change', (c) => handle(c, (body) => ops.proposeSettingsChange(body)))
    .post('/site.list_proposals', (c) => handle(c, (body) => ops.listProposals(body)))
  return app
}

export const name = 'agent-tools'
export const inject = ['router', 'content', 'practice', 'db']

export function apply(ctx: Context): void {
  const deps: AgentToolsDeps = { content: ctx.content, practice: ctx.practice, db: ctx.db }
  ctx.router.route('/operations', operationsApp(buildOperations(deps)))
  // The frame chat's DSH tools registry, when the host has one; on the app's own server this stays absent and the app runs normally.
  ctx.inject(['tools'], (inner) => {
    const tools = buildAgentTools(deps)
    for (const tool of tools) inner.effect(() => inner.tools.register(tool), `agent-tools: ${tool.name}`)
  })
}
