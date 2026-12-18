import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildAgentTools, MAX_PENDING_PROPOSALS, operationsCallerAllowed } from '../plugins/agent-tools/index.ts'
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
    app.root.router.request(`/operations/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer test-operations-token' }, body: JSON.stringify(body) })

  // Outside WebBoxes the operations are off unless DENTAL_OPERATIONS_TOKEN is set and presented.
  const refused = await app.root.router.request('/operations/site.overview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  assert.equal(refused.status, 401)
  process.env.DENTAL_OPERATIONS_TOKEN = 'test-operations-token'
  try {
    const wrong = await app.root.router.request('/operations/site.overview', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer wrong-token' }, body: '{}' })
    assert.equal(wrong.status, 401)
    const noHeader = await app.root.router.request('/operations/site.get_content', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"key":"home.hero.title"}' })
    assert.equal(noHeader.status, 401)
    const byHeader = await app.root.router.request('/operations/site.get_content', { method: 'POST', headers: { 'content-type': 'application/json', 'x-dental-operations-token': 'test-operations-token' }, body: '{"key":"home.hero.title"}' })
    assert.equal(byHeader.status, 200)

  const overview = await op('site.overview')
  assert.equal(overview.status, 200)
  assert.equal(((await overview.json()) as { practice: { name: string } }).practice.name, 'Zahnarztpraxis Dr. Muster')

  const one = await op('site.get_content', { key: 'home.hero.title' })
  assert.equal(one.status, 200)
  assert.equal(((await one.json()) as { de: string }).de, 'Zahnmedizin in Wien mit Ruhe und Zeit')
  const bad = await op('site.get_content', { key: 'nope' })
  assert.equal(bad.status, 400)
  assert.match(((await bad.json()) as { error: string }).error, /Unknown content key/)
  const badJson = await app.root.router.request('/operations/site.get_content', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer test-operations-token' }, body: '{' })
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
  } finally {
    delete process.env.DENTAL_OPERATIONS_TOKEN
  }
})

test('on a WebBoxes box the operations accept only the broker envelope or the box agent loopback call, and cap pending proposals', async () => {
  const saved = { broker: process.env.WEBBOXES_BROKER_URL, token: process.env.WEBBOXES_BOX_TOKEN, ops: process.env.DENTAL_OPERATIONS_TOKEN }
  delete process.env.WEBBOXES_BROKER_URL
  delete process.env.WEBBOXES_BOX_TOKEN
  delete process.env.DENTAL_OPERATIONS_TOKEN
  const app = await booted()
  const call = (headers: Record<string, string>, body: Record<string, unknown> = {}) =>
    app.root.router.request('/operations/site.propose_content_change', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
  try {
    // Outside WebBoxes even a forged broker header is refused.
    const forged = await call({ 'webboxes-org': 'some-org' }, { key: 'home.hero.title', locale: 'de', value: 'Forged' })
    assert.equal(forged.status, 401)

    process.env.WEBBOXES_BOX_TOKEN = 'wbx_box_00000000-0000-0000-0000-000000000000_test'
    // On a box: no broker envelope and no loopback peer (a request through the public gate) is refused.
    const throughGate = await call({}, { key: 'home.hero.title', locale: 'de', value: 'Through gate' })
    assert.equal(throughGate.status, 401)
    const emptyOrg = await call({ 'webboxes-org': '  ' }, { key: 'home.hero.title', locale: 'de', value: 'Empty org' })
    assert.equal(emptyOrg.status, 401)
    // The broker envelope is accepted.
    const broker = await call({ 'webboxes-org': 'c4ad5724-2821-4164-8689-ecbf49c386c7' }, { key: 'home.hero.title', locale: 'de', value: 'Vom Broker' })
    assert.equal(broker.status, 200)
    // The caller checks: broker header only in a box, loopback only in a box and only with a loopback Host, token only when it matches.
    const env = { WEBBOXES_BOX_TOKEN: 'wbx_box_test' }
    const h = (entries: Record<string, string>) => new Headers(entries)
    assert.equal(operationsCallerAllowed({ headers: h({ 'webboxes-org': 'org' }), env }), true)
    assert.equal(operationsCallerAllowed({ headers: h({ 'webboxes-org': 'org' }), env: {} }), false)
    assert.equal(operationsCallerAllowed({ headers: h({ host: '127.0.0.1:8000' }), remoteAddress: '127.0.0.1', env }), true)
    assert.equal(operationsCallerAllowed({ headers: h({ host: 'dental-clinic-proof.webboxes.ai' }), remoteAddress: '127.0.0.1', env }), false)
    assert.equal(operationsCallerAllowed({ headers: h({ host: '127.0.0.1:8000' }), remoteAddress: '172.18.0.1', env }), false)
    assert.equal(operationsCallerAllowed({ headers: h({ host: '127.0.0.1:8000' }), remoteAddress: '127.0.0.1', env: {} }), false)
    assert.equal(operationsCallerAllowed({ headers: h({ authorization: 'Bearer abc' }), env: { DENTAL_OPERATIONS_TOKEN: 'abc' } }), true)
    assert.equal(operationsCallerAllowed({ headers: h({ authorization: 'Bearer abd' }), env: { DENTAL_OPERATIONS_TOKEN: 'abc' } }), false)

    // Pending proposals are capped; a rejected or approved one frees a place.
    await app.root.db.run(`DELETE FROM proposals`)
    const brokerHeaders = { 'webboxes-org': 'org-1' }
    const body = { key: 'home.hero.title', locale: 'de', value: 'Kurz', reason: 'viele' }
    for (let index = 0; index < MAX_PENDING_PROPOSALS; index += 1) {
      const res = await call(brokerHeaders, body)
      assert.equal(res.status, 200, `proposal ${String(index + 1)} is accepted`)
    }
    const over = await call(brokerHeaders, body)
    assert.equal(over.status, 400)
    assert.match(((await over.json()) as { error: string }).error, /already 50 pending proposals/)
    const pending = await app.root.db.get<{ count: number }>(`SELECT COUNT(*) AS count FROM proposals WHERE status = 'pending'`)
    assert.equal(pending?.count, MAX_PENDING_PROPOSALS)
    await app.root.db.run(`UPDATE proposals SET status = 'rejected' WHERE id = (SELECT id FROM proposals LIMIT 1)`)
    assert.equal((await call(brokerHeaders, body)).status, 200)

    // Size limits: a content value over 20000 characters, a setting value over 300, and an oversized body are refused.
    const tooLong = await call(brokerHeaders, { key: 'home.hero.subtitle', locale: 'de', value: 'x'.repeat(20_001) })
    assert.equal(tooLong.status, 400)
    assert.match(((await tooLong.json()) as { error: string }).error, /longer than 20000/)
    const settingLong = await app.root.router.request('/operations/site.propose_settings_change', { method: 'POST', headers: { 'content-type': 'application/json', ...brokerHeaders }, body: JSON.stringify({ target: 'practice.phone', value: 'x'.repeat(301) }) })
    assert.equal(settingLong.status, 400)
    const huge = await app.root.router.request('/operations/site.propose_content_change', { method: 'POST', headers: { 'content-type': 'application/json', ...brokerHeaders }, body: JSON.stringify({ key: 'home.hero.title', locale: 'de', value: 'x'.repeat(65_000) }) })
    assert.equal(huge.status, 400)
  } finally {
    if (saved.broker === undefined) delete process.env.WEBBOXES_BROKER_URL
    else process.env.WEBBOXES_BROKER_URL = saved.broker
    if (saved.token === undefined) delete process.env.WEBBOXES_BOX_TOKEN
    else process.env.WEBBOXES_BOX_TOKEN = saved.token
    if (saved.ops === undefined) delete process.env.DENTAL_OPERATIONS_TOKEN
    else process.env.DENTAL_OPERATIONS_TOKEN = saved.ops
  }
})
