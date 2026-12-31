import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { pinnedInstance, withPort } from '@acryldev/instance'
import { type CrmState, memoryStore } from '../plugins/crm/index.ts'
import { createApp, readManifest } from '../src/app.ts'
import { NOW, projectRoot, withApp } from './support.ts'

const scratch = join(projectRoot, '.acrylblends', 'test')
mkdirSync(scratch, { recursive: true })

const TOOL_NAMES = [
  'companies_list',
  'companies_add',
  'contacts_list',
  'contacts_add',
  'deals_list',
  'deals_add',
  'deals_move',
  'followups_list',
  'followups_add',
]

/** The names the door's `tools.expose` lists in blend.yaml. */
function exposed(): string[] {
  const row = readManifest().plugins.find((plugin) => plugin.id === 'acryl-door')
  return (row?.config as { tools?: { expose?: string[] } } | undefined)?.tools?.expose ?? []
}

const canListen = await new Promise<boolean>((done) => {
  const probe = createServer()
  probe.once('error', (error: NodeJS.ErrnoException) => done(!(error.code === 'EPERM' || error.code === 'EACCES')))
  probe.listen(0, '127.0.0.1', () => probe.close(() => done(true)))
})

describe('crm tools', () => {
  test('every exposed name is a registered tool, and the registry holds nothing else', async () => {
    const expose = exposed()
    assert.deepEqual([...expose].sort(), [...TOOL_NAMES].sort())
    await withApp(async (app) => {
      const listed = app.root.tools.list()
      assert.deepEqual(listed.map((tool) => tool.name).sort(), [...expose].sort())
      for (const tool of listed) {
        assert.ok(tool.description.length > 0, `${tool.name} has a description`)
        assert.equal((tool.parameters as { type?: unknown }).type, 'object', `${tool.name} takes an object`)
        assert.equal((tool.parameters as { additionalProperties?: unknown }).additionalProperties, false, `${tool.name} refuses unknown fields`)
      }
    })
  })

  test('companies_list finds companies and refuses a query that is not text', () =>
    withApp(async (app) => {
      const found = (await app.root.tools.call('companies_list', { query: 'robotics' })) as Array<{ id: string }>
      assert.deepEqual(found.map((company) => company.id), ['company-acme'])
      assert.equal(((await app.root.tools.call('companies_list', {})) as unknown[]).length, 7)
      await assert.rejects(() => app.root.tools.call('companies_list', { query: 5 }), /query must be text/)
    }))

  test('companies_add adds a company and refuses a duplicate name', () =>
    withApp(async (app) => {
      const added = (await app.root.tools.call('companies_add', { name: 'Orbit Labs', industry: 'Space' })) as { id: string; name: string; industry: string }
      assert.equal(added.name, 'Orbit Labs')
      assert.equal(added.industry, 'Space')
      assert.equal(app.root.crm.company(added.id).name, 'Orbit Labs')
      await assert.rejects(() => app.root.tools.call('companies_add', { name: 'Acme Robotics' }), /Acme Robotics is already in the CRM\./)
    }))

  test('contacts_list finds contacts and refuses a query that is not text', () =>
    withApp(async (app) => {
      const found = (await app.root.tools.call('contacts_list', { query: 'velocity' })) as Array<{ id: string }>
      assert.deepEqual(found.map((contact) => contact.id), ['contact-elena'])
      assert.equal(((await app.root.tools.call('contacts_list', {})) as unknown[]).length, 7)
      await assert.rejects(() => app.root.tools.call('contacts_list', { query: null }), /query must be text/)
    }))

  test('contacts_add adds a contact and refuses an invalid email', () =>
    withApp(async (app) => {
      const added = (await app.root.tools.call('contacts_add', {
        name: 'Noor Haddad',
        email: 'noor@acme-robotics.example',
        companyId: 'company-acme',
      })) as { id: string; companyId?: string }
      assert.equal(added.companyId, 'company-acme')
      assert.ok(app.root.crm.contacts().some((contact) => contact.name === 'Noor Haddad'))
      await assert.rejects(() => app.root.tools.call('contacts_add', { name: 'Bad', email: 'not-an-email' }), /is not an email address/)
    }))

  test('deals_list finds deals and refuses a query that is not text', () =>
    withApp(async (app) => {
      const found = (await app.root.tools.call('deals_list', { query: 'meridian' })) as Array<{ id: string }>
      assert.deepEqual(found.map((deal) => deal.id), ['deal-meridian'])
      assert.equal(((await app.root.tools.call('deals_list', {})) as unknown[]).length, 7)
      await assert.rejects(() => app.root.tools.call('deals_list', { query: ['meridian'] }), /query must be text/)
    }))

  test('deals_add adds a deal and refuses a company that does not exist', () =>
    withApp(async (app) => {
      const added = (await app.root.tools.call('deals_add', {
        companyId: 'company-acme',
        title: 'Spare parts portal',
        value: 8000,
        closeDate: '2026-12-01',
        stage: 'proposal',
        contactId: 'contact-marc',
      })) as { id: string; stage: string; probability: number; value: number }
      assert.equal(added.stage, 'proposal')
      assert.equal(added.probability, 60)
      assert.equal(added.value, 8000)
      assert.equal(app.root.crm.deal(added.id).title, 'Spare parts portal')
      await assert.rejects(
        () => app.root.tools.call('deals_add', { companyId: 'company-nope', title: 'X', value: 100, closeDate: '2026-12-01' }),
        /That company does not exist\./,
      )
    }))

  test('deals_move moves a deal and refuses closing it as won', () =>
    withApp(async (app) => {
      const moved = (await app.root.tools.call('deals_move', { dealId: 'deal-acme', stage: 'negotiation' })) as { stage: string }
      assert.equal(moved.stage, 'negotiation')
      assert.equal(app.root.crm.deal('deal-acme').probability, 80)
      await assert.rejects(
        () => app.root.tools.call('deals_move', { dealId: 'deal-acme', stage: 'won' }),
        /Won and lost are set with the confirmation on the deal\./,
      )
    }))

  test('followups_list lists follow-ups and refuses an unknown state', () =>
    withApp(async (app) => {
      const all = (await app.root.tools.call('followups_list', {})) as Array<{ task: { id: string } }>
      assert.equal(all.length, 5)
      const overdue = (await app.root.tools.call('followups_list', { state: 'overdue' })) as Array<{ task: { id: string } }>
      assert.deepEqual(overdue.map((followUp) => followUp.task.id), ['task-3'])
      await assert.rejects(() => app.root.tools.call('followups_list', { state: 'tomorrow' }), /state must be overdue, today or later\./)
    }))

  test('followups_add sets a deal\'s next follow-up and refuses a bad date', () =>
    withApp(async (app) => {
      const task = (await app.root.tools.call('followups_add', {
        dealId: 'deal-acme',
        title: 'Share the overview',
        dueAt: '2026-11-12',
        channel: 'Call',
      })) as { id: string; dealId: string; dueAt: string; channel: string; status: string }
      assert.equal(task.dealId, 'deal-acme')
      assert.equal(task.dueAt, '2026-11-12T09:00')
      assert.equal(task.channel, 'Call')
      assert.equal(task.status, 'open')
      assert.equal(app.root.crm.nextAction('deal-acme')?.id, task.id)
      await assert.rejects(
        () => app.root.tools.call('followups_add', { dealId: 'deal-acme', title: 'Chase', dueAt: 'tomorrow' }),
        /must be a date like/,
      )
    }))

  test('the app starts without the crm-tools row, and has no tools then', async () => {
    const manifest = readManifest()
    const withoutTools = {
      ...manifest,
      plugins: manifest.plugins.map((row) => (row.id === 'crm-tools' ? { ...row, disabled: true } : row)),
    }
    await withApp(
      async (app) => {
        assert.equal(app.root.get('tools'), undefined)
        const page = await app.page('/pipeline')
        assert.equal(page.status, 200)
        assert.match(page.html, /Deals pipeline/)
      },
      { manifest: withoutTools },
    )
  })

  test(
    'the door offers exactly the exposed CRM tools, calls them, and refuses one not exposed',
    { skip: canListen ? false : 'this environment does not allow listening on a port' },
    async () => {
      const doorEnv = process.env.ACRYL_DOOR
      delete process.env.ACRYL_DOOR
      const home = await mkdtemp(join(scratch, 'door-test-'))
      let ids = 0
      const store = memoryStore<CrmState>()
      const app = await createApp(withPort(pinnedInstance(home, { root: projectRoot }), 0), {
        overrides: { crm: { store, clock: () => NOW, newId: (kind: string) => `${kind}-${++ids}` } },
      })
      try {
        const file = join(projectRoot, '.acryl', 'door.json')
        let found: { url: string; secret: string } | undefined
        for (let at = 0; at < 200 && found === undefined; at += 1) {
          try {
            found = JSON.parse(await readFile(file, 'utf8')) as { url: string; secret: string }
          } catch {
            await new Promise((done) => setTimeout(done, 10))
          }
        }
        assert.ok(found !== undefined, 'the door wrote .acryl/door.json')
        const { url, secret } = found
        const call = async (verb: string, args: Record<string, unknown> = {}) => {
          const response = await fetch(`${url}/api/acryl-door/call`, {
            method: 'POST',
            headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
            body: JSON.stringify({ verb, args }),
          })
          return (await response.json()) as { ok: boolean; value?: unknown; code?: string; message?: string }
        }
        const listed = await call('tool-list')
        assert.equal(listed.ok, true)
        assert.deepEqual((listed.value as Array<{ name: string }>).map((tool) => tool.name).sort(), [...TOOL_NAMES].sort())
        const called = await call('tool-call', { tool: 'contacts_list', args: { query: 'elena' } })
        assert.equal(called.ok, true)
        assert.deepEqual((called.value as Array<{ id: string }>).map((contact) => contact.id), ['contact-elena'])
        const refused = await call('tool-call', { tool: 'deals_move', args: { dealId: 'deal-acme', stage: 'won' } })
        assert.equal(refused.ok, false)
        assert.equal(refused.code, 'failed')
        assert.match(refused.message ?? '', /Won and lost are set with the confirmation on the deal\./)
        const hidden = await call('tool-call', { tool: 'add', args: {} })
        assert.equal(hidden.ok, false)
        assert.equal(hidden.code, 'not-exposed')
      } finally {
        await app.stop()
        if (doorEnv === undefined) delete process.env.ACRYL_DOOR
        else process.env.ACRYL_DOOR = doorEnv
        await rm(home, { recursive: true, force: true })
      }
    },
  )
})
