/**
 * The app's tools for agents: the frame and box agent read the site and propose content or settings changes; a person approves them in
 * /admin/vorschlaege before anything is public.
 *
 * Two faces over the same operations:
 * - HTTP operations under /operations/<name> (declared in blend.yaml spec.offers.operations with their /app paths), which a WebBoxes box
 *   agent calls through app_actions and app_do.
 * - DSH tools registered in the frame chat's `tools` registry when it exists (ctx.inject, so the app runs fine without it).
 */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import { Acryl, type Context as RouteContext } from '@acryldev/blends'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type {} from '@acryldev/blends/cordis/db'
import type { Db } from '@acryldev/blends/db'
import type {} from '../content/index.ts'
import type { ContentService } from '../content/index.ts'
import type {} from '../practice/index.ts'
import type { PracticeInfo, PracticeService } from '../practice/index.ts'

const PRACTICE_FIELDS = [
  'name', 'legalName', 'owner', 'street', 'zip', 'city', 'country', 'phone', 'emergencyPhone', 'emergencyService',
  'email', 'website', 'uid', 'professionalTitle', 'chamber', 'professionalLaw', 'supervisoryAuthority', 'mapLat', 'mapLng',
] as const
const BOOKING_FIELDS = ['leadTimeMinutes', 'maxDaysAhead', 'slotStepMinutes', 'autoAccept', 'holdHours', 'reminderDaysBefore'] as const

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
      if (value.length > 20_000) throw new ToolInputError('value is longer than 20000 characters.')
      const catalog = await content.catalog()
      const entry = catalog.find((item) => item.key === key)
      if (entry === undefined) throw new ToolInputError(`Unknown content key "${key}". Call site.get_content to list valid keys.`)
      const oldValue = locale === 'de' ? entry.de : entry.en
      const id = randomUUID()
      await db.run(
        `INSERT INTO proposals (id, kind, target, locale, old_value, new_value, reason, status, created_at) VALUES (?, 'content', ?, ?, ?, ?, ?, 'pending', ?)`,
        id,
        key,
        locale,
        oldValue,
        value,
        reason,
        now(),
      )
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
      await db.run(
        `INSERT INTO proposals (id, kind, target, locale, old_value, new_value, reason, status, created_at) VALUES (?, 'setting', ?, '', ?, ?, ?, 'pending', ?)`,
        id,
        target,
        oldValue,
        value,
        reason,
        now(),
      )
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

/** The JSON body of an operation call: {} for an empty body, undefined for invalid JSON or a value that is not an object. */
async function bodyOf(c: RouteContext): Promise<Record<string, unknown> | undefined> {
  let raw: string
  try {
    raw = await c.req.text()
  } catch {
    return undefined
  }
  if (raw.trim() === '') return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

/** The HTTP operations a WebBoxes box agent calls with app_do (declared in blend.yaml under spec.offers.operations). */
function operationsApp(ops: SiteOperations): Acryl {
  const handle = async (c: RouteContext, run: (body: Record<string, unknown>) => Promise<unknown>): Promise<Response> => {
    const body = await bodyOf(c)
    if (body === undefined) return c.json({ error: 'Send a JSON object body.' }, 400)
    try {
      return c.json(await run(body), 200)
    } catch (error) {
      if (error instanceof ToolInputError) return c.json({ error: error.message }, 400)
      console.error('site operation failed:', error)
      return c.json({ error: 'Internal error.' }, 500)
    }
  }
  return new Acryl()
    .post('/site.overview', (c) => handle(c, () => ops.overview()))
    .post('/site.get_content', (c) => handle(c, (body) => ops.getContent(body)))
    .post('/site.propose_content_change', (c) => handle(c, (body) => ops.proposeContentChange(body)))
    .post('/site.propose_settings_change', (c) => handle(c, (body) => ops.proposeSettingsChange(body)))
    .post('/site.list_proposals', (c) => handle(c, (body) => ops.listProposals(body)))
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
