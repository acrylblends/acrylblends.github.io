/**
 * The CRM's tools for an outside agent (Claude Code, Codex or another), offered through the door: `blend.yaml` names in the door's `tools.expose`
 * which of them an agent may list and call. Each tool calls only the `crm` service, so the domain's rules and refusals apply.
 *
 * The plugin provides the app's `tools` registry because an ACRYL CORE app has no built-in agent to bring one; the door reads it and registers
 * its own `door_*` verbs there. The registry and the tools leave with this row.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '../crm/index.ts'

export const name = 'crm-tools'
export const inject = ['crm']

export interface Tool {
  readonly description: string
  readonly parameters: Readonly<Record<string, unknown>>
  run(input: unknown, options?: { readonly signal?: AbortSignal; readonly page?: string }): unknown | Promise<unknown>
}

export interface Tools {
  /** @returns the function that removes the tool. @throws when the name is taken. */
  register(name: string, tool: Tool): () => void
  list(): Array<{ name: string; description: string; parameters?: Readonly<Record<string, unknown>> }>
  call(name: string, input: unknown): Promise<unknown>
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    tools: Tools
  }
}

type Schema = Readonly<Record<string, unknown>>

const object = (properties: Record<string, unknown>, required: readonly string[] = []): Schema => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})
const text = (description: string): Schema => ({ type: 'string', description })
const fields = (input: unknown): Record<string, unknown> =>
  typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {}
const queryOf = (input: Record<string, unknown>): string => {
  const query = input.query
  if (query === undefined) return ''
  if (typeof query !== 'string') throw new Error('query must be text.')
  return query.trim().toLowerCase()
}

export function apply(ctx: Context): void {
  const { crm } = ctx
  const table = new Map<string, Tool>()
  const registry: Tools = {
    register(name, tool) {
      if (table.has(name)) throw new Error(`tool "${name}" is already registered`)
      table.set(name, tool)
      return () => void table.delete(name)
    },
    list: () => [...table].map(([name, tool]) => ({ name, description: tool.description, parameters: tool.parameters })),
    async call(name, input) {
      const tool = table.get(name)
      if (tool === undefined) throw new Error(`unknown tool "${name}"`)
      return await tool.run(input)
    },
  }
  ctx.provide('tools', registry)
  const register = (name: string, tool: Tool): void => {
    ctx.effect(() => registry.register(name, tool), `crm-tools: ${name}`)
  }

  register('companies_list', {
    description:
      'List companies, or find them: query matches the name, industry or website, ignoring case. The id is a companyId for contacts_add and deals_add.',
    parameters: object({ query: text('Text to match; absent lists every company.') }),
    run: (input) => {
      const query = queryOf(fields(input))
      const all = crm.companies()
      return query === '' ? all : all.filter((company) => `${company.name} ${company.industry} ${company.website}`.toLowerCase().includes(query))
    },
  })

  register('companies_add', {
    description: 'Add a company. The name is required and must not already be in the CRM; website and industry are optional.',
    parameters: object(
      { name: text('The company name.'), website: text('The website, optional.'), industry: text('The industry, optional.') },
      ['name'],
    ),
    run: (input) => {
      const { name, website, industry } = fields(input)
      return crm.createCompany({ name, website, industry })
    },
  })

  register('contacts_list', {
    description:
      'List contacts, or find them: query matches the name, email, role or company name, ignoring case. The id is a contactId for deals_add; companyId is an id from companies_list.',
    parameters: object({ query: text('Text to match; absent lists every contact.') }),
    run: (input) => {
      const query = queryOf(fields(input))
      const all = crm.contacts()
      if (query === '') return all
      return all.filter((contact) => {
        const company = contact.companyId === undefined ? '' : crm.company(contact.companyId).name
        return `${contact.name} ${contact.email} ${contact.role} ${company}`.toLowerCase().includes(query)
      })
    },
  })

  register('contacts_add', {
    description:
      'Add a contact. companyId is an id from companies_list; leave it out for a contact with no company. The email, when given, must be an email address that no other contact uses.',
    parameters: object(
      {
        name: text('The contact name.'),
        email: text('The email address, optional.'),
        role: text('The role, optional.'),
        companyId: text('An id from companies_list, optional.'),
      },
      ['name'],
    ),
    run: (input) => {
      const { name, email, role, companyId } = fields(input)
      return crm.createContact({ name, email, role, companyId })
    },
  })

  register('deals_list', {
    description:
      'List deals, or find them: query matches the deal title, company name or contact name, ignoring case. The id is a dealId for deals_move and followups_add. Sorted by close date.',
    parameters: object({ query: text('Text to match; absent lists every deal.') }),
    run: (input) => crm.filtered({ q: queryOf(fields(input)) }),
  })

  register('deals_add', {
    description:
      'Add a deal to a company. companyId is an id from companies_list, title the deal name, value the amount in EUR, closeDate a date like 2026-11-14. stage is qualified, proposal or negotiation (default qualified). contactId is an id from contacts_list; the contact must work at the deal\'s company or have no company.',
    parameters: object(
      {
        companyId: text('An id from companies_list.'),
        title: text('The deal title.'),
        value: { type: 'number', description: 'The deal value in EUR, e.g. 12000.' },
        closeDate: text('The expected close date, a date like 2026-11-14.'),
        stage: { type: 'string', enum: ['qualified', 'proposal', 'negotiation'], description: 'The starting stage; default qualified.' },
        contactId: text('An id from contacts_list, optional.'),
      },
      ['companyId', 'title', 'value', 'closeDate'],
    ),
    run: (input) => {
      const { companyId, title, value, closeDate, contactId, stage } = fields(input)
      return crm.createDeal({ companyId, title, value, closeDate, contactId, stage })
    },
  })

  register('deals_move', {
    description:
      'Move a deal to another open stage: qualified, proposal or negotiation. dealId is an id from deals_list. A closed deal can be moved back to an open stage to reopen it; closing a deal as won or lost needs the confirmation on the deal page, so this tool refuses won and lost.',
    parameters: object(
      {
        dealId: text('An id from deals_list.'),
        stage: { type: 'string', enum: ['qualified', 'proposal', 'negotiation'], description: 'The stage to move the deal to.' },
      },
      ['dealId', 'stage'],
    ),
    run: (input) => {
      const { dealId, stage } = fields(input)
      return crm.moveDeal(typeof dealId === 'string' ? dealId : '', stage)
    },
  })

  register('followups_list', {
    description:
      'List open follow-ups, soonest first: each task with its deal, company and state (overdue, today or later). The task\'s dealId is an id from deals_list.',
    parameters: object({
      state: { type: 'string', enum: ['overdue', 'today', 'later'], description: 'Only follow-ups in this state; absent lists every open one.' },
    }),
    run: (input) => {
      const { state } = fields(input)
      if (state === undefined) return crm.followUps()
      if (state !== 'overdue' && state !== 'today' && state !== 'later') throw new Error('state must be overdue, today or later.')
      return crm.followUps().filter((followUp) => followUp.state === state)
    },
  })

  register('followups_add', {
    description:
      'Set a deal\'s next follow-up (its next action): dealId is an id from deals_list, title the action, dueAt a date like 2026-11-14 or a date and time like 2026-11-14T09:00 (a date alone means 09:00), channel Email, Call or Meeting (default Email). The deal\'s open follow-up is replaced.',
    parameters: object(
      {
        dealId: text('An id from deals_list.'),
        title: text('The next action.'),
        dueAt: text('When it is due: 2026-11-14 or 2026-11-14T09:00.'),
        channel: { type: 'string', enum: ['Email', 'Call', 'Meeting'], description: 'How to follow up; default Email.' },
      },
      ['dealId', 'title', 'dueAt'],
    ),
    run: (input) => {
      const { dealId, title, dueAt, channel } = fields(input)
      return crm.setNextAction(typeof dealId === 'string' ? dealId : '', { title, dueAt, channel })
    },
  })
}
