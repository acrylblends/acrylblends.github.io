/**
 * The app's tools for agents: the frame and box agent read the site and propose content or settings changes; a person approves them in
 * /admin/vorschlaege before anything is public.
 *
 * Two faces over the same operations:
 * - HTTP operations under /operations/<name> (declared in blend.yaml spec.offers.operations with their /app paths), which a WebBoxes box
 *   agent calls through app_actions and app_do.
 * - DSH tools registered in the frame chat's `tools` registry when it exists (ctx.inject, so the app runs fine without it).
 */
import { AsyncLocalStorage } from 'node:async_hooks'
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
import { createKit, type Kit } from '@acryldev/webboxes-kit'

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
        'Overview of this physiotherapy practice website: practice facts, content groups, treatments with session lengths and home visits, booking rules, hero video source and the number of open proposals. Read-only.',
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

const BODY_MESSAGE = 'Send a JSON object body (at most 64000 characters).'
const INPUT_ERROR_PREFIX = '__webboxes_input_error__:'
const REFUSED_BODY = { error: 'The call is not signed by the platform.' }

type Env = Readonly<Record<string, string | undefined>>

const jsonResponse = (status: number, body: unknown): Response =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

const envText = (value: string | undefined): string => (value ?? '').trim()

/** True in a WebBoxes box: the kit's platform provider needs both the broker URL and the box token. */
export function isBoxEnv(env: Env = process.env): boolean {
  return envText(env.WEBBOXES_BROKER_URL) !== '' && envText(env.WEBBOXES_BOX_TOKEN) !== ''
}

/** A matching operations token (PHYSIO_OPERATIONS_TOKEN), compared in constant time. */
export function operationsTokenAllowed(headers: Headers, env: Env = process.env): boolean {
  const expected = envText(env.PHYSIO_OPERATIONS_TOKEN)
  if (expected === '') return false
  const authorization = headers.get('authorization') ?? ''
  const presented = authorization.toLowerCase().startsWith('bearer ')
    ? authorization.slice(7).trim()
    : (headers.get('x-physio-operations-token') ?? '').trim()
  return presented !== '' && safeEqual(presented, expected)
}

const isLoopbackAddress = (address: string | undefined): boolean =>
  address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1' || (address !== undefined && address.startsWith('127.'))
const isLoopbackHost = (host: string): boolean => /^(127\.|localhost(\b|:)|\[::1\](:|$)|::1(:|$))/i.test(host.trim())

/** The box agent's direct loopback call (app_do), which carries no broker signature; the public gate never matches this. */
function isDirectBoxCall(c: RouteContext): boolean {
  try {
    return isLoopbackAddress(getConnInfo(c).remote.address) && isLoopbackHost(c.req.raw.headers.get('host') ?? '')
  } catch {
    return false
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

interface OperationEntry {
  readonly run: (input: Record<string, unknown>) => Promise<unknown>
}

function operationTable(ops: SiteOperations): Record<string, OperationEntry> {
  return {
    'site.overview': { run: () => ops.overview() },
    'site.get_content': { run: (input) => ops.getContent(input) },
    'site.propose_content_change': { run: (input) => ops.proposeContentChange(input) },
    'site.propose_settings_change': { run: (input) => ops.proposeSettingsChange(input) },
    'site.list_proposals': { run: (input) => ops.listProposals(input) },
  }
}

/** The operation name from a request path, at /operations/ or under a host mount prefix such as /app/operations/. */
function operationNameOf(url: string): string {
  const pathname = new URL(url).pathname
  const marker = '/operations/'
  const at = pathname.lastIndexOf(marker)
  if (at === -1) return ''
  try {
    return decodeURIComponent(pathname.slice(at + marker.length))
  } catch {
    return pathname.slice(at + marker.length)
  }
}

/**
 * The HTTP operations a WebBoxes box agent or the broker calls (declared in blend.yaml under spec.offers.operations).
 * In a box the WebBoxes kit serves them: it verifies the broker's signed call at the operation path or under the app's mount prefix
 * (/app/operations/<name>), refuses an unsigned call with one generic 401 and keeps the replay window. Outside a box, and for the box
 * agent's direct loopback call or a matching operations token, the same operations run directly.
 */
export function operationsApp(ops: SiteOperations): Acryl {
  const app = new Acryl()
  const table = operationTable(ops)
  const requestContext = new AsyncLocalStorage<{ readonly oversized: boolean; readonly badBody: boolean }>()
  let cached: { readonly key: string; readonly kit: Kit } | undefined

  const envKey = (env: Env): string =>
    [env.WEBBOXES_BROKER_URL, env.WEBBOXES_BOX_TOKEN, env.WEBBOX_ID, env.WEBBOXES_WEBHOOK_SECRET].map((value) => value ?? '').join('\n')

  const kitFor = (env: Env): Kit | undefined => {
    if (!isBoxEnv(env)) return undefined
    const key = envKey(env)
    if (cached?.key === key) return cached.kit
    try {
      const kit = createKit({ env })
      for (const [name, entry] of Object.entries(table)) {
        kit.boxes.offer(name, async (input) => {
          const state = requestContext.getStore()
          if (state?.oversized === true || state?.badBody === true || !isRecord(input))
            throw new Error(`${INPUT_ERROR_PREFIX}${BODY_MESSAGE}`)
          try {
            return await entry.run(input)
          } catch (error) {
            if (error instanceof ToolInputError) throw new Error(`${INPUT_ERROR_PREFIX}${error.message}`)
            throw error
          }
        })
      }
      cached = { key, kit }
      return kit
    } catch (error) {
      console.error('agent-tools: could not create the WebBoxes kit:', error)
      return undefined
    }
  }

  const refuse = (): Response => jsonResponse(401, REFUSED_BODY)

  const handleDirect = async (c: RouteContext): Promise<Response> => {
    let raw = ''
    try {
      raw = await c.req.text()
    } catch {
      return refuse()
    }
    if (raw.length > MAX_BODY_BYTES) return jsonResponse(400, { error: BODY_MESSAGE })
    let input: Record<string, unknown> = {}
    if (raw.trim() !== '') {
      try {
        const parsed: unknown = JSON.parse(raw)
        if (!isRecord(parsed)) return jsonResponse(400, { error: BODY_MESSAGE })
        input = parsed
      } catch {
        return jsonResponse(400, { error: BODY_MESSAGE })
      }
    }
    const entry = table[operationNameOf(c.req.url)]
    if (entry === undefined) return jsonResponse(404, { error: 'no such operation' })
    try {
      return jsonResponse(200, await entry.run(input))
    } catch (error) {
      if (error instanceof ToolInputError) return jsonResponse(400, { error: error.message })
      console.error('site operation failed:', error)
      return jsonResponse(500, { error: 'Internal error.' })
    }
  }

  const handleKit = async (c: RouteContext, kit: Kit): Promise<Response> => {
    let raw = ''
    try {
      raw = await c.req.raw.clone().text()
    } catch {
      raw = ''
    }
    const oversized = raw.length > MAX_BODY_BYTES
    let badBody = false
    if (raw.trim() === '') badBody = raw !== ''
    else {
      try {
        const parsed: unknown = JSON.parse(raw)
        badBody = !isRecord(parsed)
      } catch {
        badBody = true
      }
    }
    const answer = await requestContext.run({ oversized, badBody }, () => kit.handle(c.req.raw))
    if (answer === null) return jsonResponse(404, { error: 'no such operation' })
    if (answer.status === 500) {
      const body = (await answer.clone().json().catch(() => null)) as { error?: unknown } | null
      const message = typeof body?.error === 'string' ? body.error : ''
      if (message.startsWith(INPUT_ERROR_PREFIX)) return jsonResponse(400, { error: message.slice(INPUT_ERROR_PREFIX.length) })
      if (oversized || badBody) return jsonResponse(400, { error: BODY_MESSAGE })
      console.error('site operation failed:', message)
      return jsonResponse(500, { error: 'Internal error.' })
    }
    return answer
  }

  const serve = async (c: RouteContext): Promise<Response> => {
    const env = process.env
    if (operationsTokenAllowed(c.req.raw.headers, env)) return handleDirect(c)
    if (isBoxEnv(env) && isDirectBoxCall(c)) return handleDirect(c)
    const kit = kitFor(env)
    if (kit === undefined) return refuse()
    // The unsigned compatibility flag trusts the envelope headers, so like before it still needs the org an unsigned broker call carries;
    // the public gate strips every webboxes-* header from visitors.
    const headers = c.req.raw.headers
    const signed = headers.has('webboxes-signature') || headers.has('webboxes-timestamp') || headers.has('webboxes-call-id')
    if (!signed && (headers.get('webboxes-org') ?? '').trim() === '') return refuse()
    return handleKit(c, kit)
  }

  app
    .post('/site.overview', (c) => serve(c))
    .post('/site.get_content', (c) => serve(c))
    .post('/site.propose_content_change', (c) => serve(c))
    .post('/site.propose_settings_change', (c) => serve(c))
    .post('/site.list_proposals', (c) => serve(c))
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
