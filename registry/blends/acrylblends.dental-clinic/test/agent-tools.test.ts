import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildAgentTools } from '../plugins/agent-tools/index.ts'
import { booted, formPost, setupAdmin } from './support.ts'

type App = Awaited<ReturnType<typeof booted>>

interface CallableTool {
  readonly name: string
  execute(args: Record<string, unknown>, exec: unknown): Promise<unknown>
}

function agentTools(app: App): (name: string) => CallableTool {
  const tools = buildAgentTools({ content: app.root.content, practice: app.root.practice, db: app.root.db }) as unknown as CallableTool[]
  return (name) => {
    const tool = tools.find((item) => item.name === name)
    assert.ok(tool !== undefined, `tool ${name} exists`)
    return tool
  }
}

test('the agent tools read the site and propose content and settings changes that wait for approval', async () => {
  const app = await booted()
  const tool = agentTools(app)

  const overview = JSON.parse(String(await tool('site_overview').execute({}, {}))) as { practice: { name: string }; treatments: unknown[]; pendingProposals: number }
  assert.equal(overview.practice.name, 'Zahnarztpraxis Dr. Muster')
  assert.equal(overview.treatments.length, 9)
  assert.equal(overview.pendingProposals, 0)

  const groups = JSON.parse(String(await tool('site_get_content').execute({}, {}))) as { groups: Array<{ group: string; keys: string[] }> }
  assert.ok(groups.groups.some((item) => item.group === 'Startseite' && item.keys.includes('home.hero.title')))
  const group = JSON.parse(String(await tool('site_get_content').execute({ group: 'Termin buchen', locale: 'de' }, {}))) as Array<{ key: string; value: string }>
  assert.ok(group.some((item) => item.key === 'booking.title' && item.value === 'Termin buchen'))
  const one = JSON.parse(String(await tool('site_get_content').execute({ key: 'home.hero.title' }, {}))) as { de: string; en: string }
  assert.equal(one.de, 'Zahnmedizin in Wien mit Ruhe und Zeit')
  await assert.rejects(tool('site_get_content').execute({ key: 'nicht.vorhanden' }, {}), /Unknown content key/)

  // A content proposal does not change the site until approved.
  const contentProposal = JSON.parse(String(await tool('site_propose_content_change').execute({
    key: 'home.hero.title',
    locale: 'de',
    value: 'Zahnmedizin in Wien, ruhig erklärt',
    reason: 'Kürzer und klarer',
  }, {}))) as { ok: boolean; id: string; status: string }
  assert.equal(contentProposal.ok, true)
  assert.equal(contentProposal.status, 'pending')
  assert.equal(await app.root.content.text('home.hero.title', 'de'), 'Zahnmedizin in Wien mit Ruhe und Zeit')
  assert.doesNotMatch(await (await app.root.router.request('/')).text(), /ruhig erklärt/)

  // A setting proposal for a field the agent may change.
  const settingProposal = JSON.parse(String(await tool('site_propose_settings_change').execute({
    target: 'practice.phone',
    value: '+43 1 555 0177',
    reason: 'Neue Telefonnummer',
  }, {}))) as { ok: boolean; id: string }
  assert.equal(settingProposal.ok, true)

  // A setting the agent may not change is refused before any proposal is stored.
  await assert.rejects(tool('site_propose_settings_change').execute({ target: 'practice.adminPassword', value: 'x' }, {}), /Unknown practice setting/)
  await assert.rejects(tool('site_propose_settings_change').execute({ target: 'site.hero.youtubeUrl', value: 'https://youtu.be/abcdefghijk' }, {}), /practice\. or booking\./)

  const listed = JSON.parse(String(await tool('site_list_proposals').execute({}, {}))) as Array<{ id: string; status: string; kind: string }>
  assert.equal(listed.length, 2)
  assert.ok(listed.every((item) => item.status === 'pending'))
  assert.equal(JSON.parse(String(await tool('site_list_proposals').execute({ status: 'approved' }, {}))).length, 0)

  // A person approves both in the admin; only then are they public.
  const cookie = await setupAdmin(app)
  const approveContent = await app.root.router.request(`/admin/vorschlaege/${contentProposal.id}/genehmigen`, formPost({}, cookie))
  assert.equal(approveContent.status, 303)
  assert.equal(await app.root.content.text('home.hero.title', 'de'), 'Zahnmedizin in Wien, ruhig erklärt')
  assert.match(await (await app.root.router.request('/')).text(), /Zahnmedizin in Wien, ruhig erklärt/)
  const approveSetting = await app.root.router.request(`/admin/vorschlaege/${settingProposal.id}/genehmigen`, formPost({}, cookie))
  assert.equal(approveSetting.status, 303)
  assert.equal((await app.root.practice.info()).phone, '+43 1 555 0177')
  assert.match(await (await app.root.router.request('/impressum')).text(), /\+43 1 555 0177/)

  const approved = JSON.parse(String(await tool('site_list_proposals').execute({ status: 'approved' }, {}))) as Array<{ id: string; status: string }>
  assert.equal(approved.length, 2)
  assert.ok(approved.every((item) => item.status === 'approved'))
  const overviewAfter = JSON.parse(String(await tool('site_overview').execute({}, {}))) as { pendingProposals: number }
  assert.equal(overviewAfter.pendingProposals, 0)
})

test('the HTTP operations give a WebBoxes box agent the same tools, and a person approves the proposals in the admin', async () => {
  const app = await booted()
  const op = (name: string, body: Record<string, unknown> = {}) =>
    app.root.router.request(`/operations/${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

  const overview = await op('site.overview')
  assert.equal(overview.status, 200)
  assert.equal(((await overview.json()) as { practice: { name: string } }).practice.name, 'Zahnarztpraxis Dr. Muster')

  const one = await op('site.get_content', { key: 'home.hero.title' })
  assert.equal(one.status, 200)
  assert.equal(((await one.json()) as { de: string }).de, 'Zahnmedizin in Wien mit Ruhe und Zeit')
  const bad = await op('site.get_content', { key: 'nope' })
  assert.equal(bad.status, 400)
  assert.match(((await bad.json()) as { error: string }).error, /Unknown content key/)
  const badJson = await app.root.router.request('/operations/site.get_content', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' })
  assert.equal(badJson.status, 400)

  const question = (await (await op('site.propose_content_change', { key: 'faq.item7.question', locale: 'de', value: 'Bietet die Praxis Hausbesuche an?', reason: 'Neue FAQ-Frage' })).json()) as { ok: boolean; id: string; status: string }
  assert.equal(question.ok, true)
  assert.equal(question.status, 'pending')
  const answer = (await (await op('site.propose_content_change', { key: 'faq.item7.answer', locale: 'de', value: 'Hausbesuche sind in Ausnahmefällen nach telefonischer Absprache möglich.', reason: 'Neue FAQ-Frage' })).json()) as { id: string }
  assert.equal(((await (await op('site.list_proposals')).json()) as unknown[]).length, 2)
  assert.doesNotMatch(await (await app.root.router.request('/faq')).text(), /Hausbesuche/)

  const cookie = await setupAdmin(app)
  for (const id of [question.id, answer.id]) {
    const approved = await app.root.router.request(`/admin/vorschlaege/${id}/genehmigen`, formPost({}, cookie))
    assert.equal(approved.status, 303)
  }
  const faq = await (await app.root.router.request('/faq')).text()
  assert.match(faq, /Bietet die Praxis Hausbesuche an\?/)
  assert.match(faq, /Hausbesuche sind in Ausnahmefällen nach telefonischer Absprache möglich\./)

  const setting = (await (await op('site.propose_settings_change', { target: 'practice.phone', value: '+43 1 555 0188', reason: 'Neu' })).json()) as { id: string }
  const approveSetting = await app.root.router.request(`/admin/vorschlaege/${setting.id}/genehmigen`, formPost({}, cookie))
  assert.equal(approveSetting.status, 303)
  assert.equal((await app.root.practice.info()).phone, '+43 1 555 0188')
})
