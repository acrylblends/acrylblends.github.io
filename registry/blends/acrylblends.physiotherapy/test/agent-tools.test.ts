import assert from 'node:assert/strict'
import { createHash, createHmac, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { Acryl } from '@acryldev/blends'
import { buildAgentTools, buildOperations, MAX_PENDING_PROPOSALS, operationsApp } from '../plugins/agent-tools/index.ts'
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
  assert.equal(overview.practice.name, 'Physiotherapie Muster')
  assert.equal(overview.treatments.length, 9)
  assert.equal(overview.pendingProposals, 0)

  const groups = JSON.parse(String(await tool('site_get_content').execute({}, {}))) as { groups: Array<{ group: string; keys: string[] }> }
  assert.ok(groups.groups.some((item) => item.group === 'Startseite' && item.keys.includes('home.hero.title')))
  const group = JSON.parse(String(await tool('site_get_content').execute({ group: 'Termin buchen', locale: 'de' }, {}))) as Array<{ key: string; value: string }>
  assert.ok(group.some((item) => item.key === 'booking.title' && item.value === 'Termin buchen'))
  const one = JSON.parse(String(await tool('site_get_content').execute({ key: 'home.hero.title' }, {}))) as { de: string; en: string }
  assert.equal(one.de, 'Physiotherapie in Wien mit Ruhe und Zeit')
  await assert.rejects(tool('site_get_content').execute({ key: 'nicht.vorhanden' }, {}), /Unknown content key/)

  // A content proposal does not change the site until approved.
  const contentProposal = JSON.parse(String(await tool('site_propose_content_change').execute({
    key: 'home.hero.title',
    locale: 'de',
    value: 'Physiotherapie in Wien, ruhig erklärt',
    reason: 'Kürzer und klarer',
  }, {}))) as { ok: boolean; id: string; status: string }
  assert.equal(contentProposal.ok, true)
  assert.equal(contentProposal.status, 'pending')
  assert.equal(await app.root.content.text('home.hero.title', 'de'), 'Physiotherapie in Wien mit Ruhe und Zeit')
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
  assert.equal(await app.root.content.text('home.hero.title', 'de'), 'Physiotherapie in Wien, ruhig erklärt')
  assert.match(await (await app.root.router.request('/')).text(), /Physiotherapie in Wien, ruhig erklärt/)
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

  // Outside WebBoxes the operations are off unless PHYSIO_OPERATIONS_TOKEN is set and presented.
  const refused = await app.root.router.request('/operations/site.overview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  assert.equal(refused.status, 401)
  process.env.PHYSIO_OPERATIONS_TOKEN = 'test-operations-token'
  try {
    const wrong = await app.root.router.request('/operations/site.overview', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer wrong-token' }, body: '{}' })
    assert.equal(wrong.status, 401)
    const noHeader = await app.root.router.request('/operations/site.get_content', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"key":"home.hero.title"}' })
    assert.equal(noHeader.status, 401)
    const byHeader = await app.root.router.request('/operations/site.get_content', { method: 'POST', headers: { 'content-type': 'application/json', 'x-physio-operations-token': 'test-operations-token' }, body: '{"key":"home.hero.title"}' })
    assert.equal(byHeader.status, 200)

  const overview = await op('site.overview')
  assert.equal(overview.status, 200)
  assert.equal(((await overview.json()) as { practice: { name: string } }).practice.name, 'Physiotherapie Muster')

  const one = await op('site.get_content', { key: 'home.hero.title' })
  assert.equal(one.status, 200)
  assert.equal(((await one.json()) as { de: string }).de, 'Physiotherapie in Wien mit Ruhe und Zeit')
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
    delete process.env.PHYSIO_OPERATIONS_TOKEN
  }
})

test('on a WebBoxes box the kit handle accepts signed calls at /operations and /app/operations and refuses unsigned ones', async () => {
  const saved = {
    broker: process.env.WEBBOXES_BROKER_URL,
    token: process.env.WEBBOXES_BOX_TOKEN,
    ops: process.env.PHYSIO_OPERATIONS_TOKEN,
    secret: process.env.WEBBOXES_WEBHOOK_SECRET,
    unsigned: process.env.WEBBOXES_ALLOW_UNSIGNED_CALLS,
  }
  delete process.env.WEBBOXES_BROKER_URL
  delete process.env.WEBBOXES_BOX_TOKEN
  delete process.env.PHYSIO_OPERATIONS_TOKEN
  delete process.env.WEBBOXES_WEBHOOK_SECRET
  delete process.env.WEBBOXES_ALLOW_UNSIGNED_CALLS
  const app = await booted()
  const SECRET = Buffer.from('0123456789abcdef'.repeat(2)).toString('base64')
  const secretBytes = Buffer.from(SECRET, 'base64')
  const envelope = { org: 'org-1', callerBox: 'box-1', person: 'user-1', rule: 'rule-1' }
  const envelopeHeaders = { 'webboxes-org': envelope.org, 'webboxes-caller-box': envelope.callerBox, 'webboxes-person': envelope.person, 'webboxes-rule': envelope.rule }
  const opPath = 'site.propose_content_change'
  const sign = (path: string, body: string, options: { timestamp?: number; callId?: string; env?: typeof envelope } = {}): Record<string, string> => {
    const env = options.env ?? envelope
    const callId = options.callId ?? randomUUID()
    const timestamp = options.timestamp ?? Math.floor(Date.now() / 1000)
    const key = createHmac('sha256', secretBytes).update('webboxes-broker-call-v1').digest()
    const bodyHash = createHash('sha256').update(body, 'utf8').digest('hex')
    const signedText = ['v1', callId, String(timestamp), 'POST', path, bodyHash, env.org, env.callerBox ?? '', env.person ?? '', env.rule ?? ''].join('\n')
    const signature = createHmac('sha256', key).update(signedText).digest('base64')
    return {
      'webboxes-signature': `v1,${signature}`,
      'webboxes-timestamp': String(timestamp),
      'webboxes-call-id': callId,
      'webboxes-org': env.org,
      ...(env.callerBox === undefined ? {} : { 'webboxes-caller-box': env.callerBox }),
      ...(env.person === undefined ? {} : { 'webboxes-person': env.person }),
      ...(env.rule === undefined ? {} : { 'webboxes-rule': env.rule }),
    }
  }
  const call = (path: string, headers: Record<string, string>, rawBody: string) =>
    app.root.router.request(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: rawBody })
  const signedCall = (name: string, body: Record<string, unknown>, options: { path?: string; signedPath?: string; timestamp?: number; callId?: string; env?: typeof envelope } = {}) => {
    const raw = JSON.stringify(body)
    const path = options.path ?? `/operations/${name}`
    return call(path, sign(options.signedPath ?? path, raw, options), raw)
  }
  // An app mounted under a host prefix, as the frame and a WebBoxes box serve it (/app/operations/<name>).
  const mounted = new Acryl().route('/app/operations', operationsApp(buildOperations({ content: app.root.content, practice: app.root.practice, db: app.root.db })))
  const mountedCall = (name: string, headers: Record<string, string>, rawBody: string) =>
    mounted.request(`/app/operations/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: rawBody })
  const body = { key: 'home.hero.title', locale: 'de', value: 'Vom Broker' }
  const raw = JSON.stringify(body)
  try {
    // Outside WebBoxes an envelope alone (or any forged signature) is refused.
    const forgedOutside = await call(`/operations/${opPath}`, { ...envelopeHeaders }, raw)
    assert.equal(forgedOutside.status, 401)

    // In a box the kit verifies signed calls; unsigned and forged calls get one generic 401 and never run the handler.
    process.env.WEBBOXES_BROKER_URL = 'http://broker.invalid'
    process.env.WEBBOXES_BOX_TOKEN = 'wbx_box_00000000-0000-0000-0000-000000000000_test'
    process.env.WEBBOXES_WEBHOOK_SECRET = SECRET
    const refusedBody = JSON.stringify({ error: 'The call is not signed by the platform.' })

    const unsigned = await call(`/operations/${opPath}`, {}, raw)
    assert.equal(unsigned.status, 401)
    assert.equal(await unsigned.text(), refusedBody)
    const unsignedEnvelope = await call(`/operations/${opPath}`, { ...envelopeHeaders }, raw)
    assert.equal(unsignedEnvelope.status, 401)
    assert.equal(await unsignedEnvelope.text(), refusedBody)
    const unsignedMounted = await mountedCall(opPath, {}, raw)
    assert.equal(unsignedMounted.status, 401)
    assert.equal(await unsignedMounted.text(), refusedBody)
    const unsignedMountedEnvelope = await mountedCall(opPath, { ...envelopeHeaders }, raw)
    assert.equal(unsignedMountedEnvelope.status, 401)
    assert.equal(await unsignedMountedEnvelope.text(), refusedBody)
    const unsignedRead = await call('/operations/site.overview', {}, '{}')
    assert.equal(unsignedRead.status, 401)

    // A signed call at /operations/<name> and at /app/operations/<name> is accepted (also when the signature names the unprefixed operation path).
    const signedRoot = await signedCall('site.overview', {})
    assert.equal(signedRoot.status, 200)
    assert.equal(((await signedRoot.json()) as { practice: { name: string } }).practice.name, 'Physiotherapie Muster')
    const signedMounted = await mountedCall('site.overview', sign('/app/operations/site.overview', '{}'), '{}')
    assert.equal(signedMounted.status, 200)
    assert.equal(((await signedMounted.json()) as { practice: { name: string } }).practice.name, 'Physiotherapie Muster')
    const signedUnprefixed = await mountedCall('site.overview', sign('/operations/site.overview', '{}'), '{}')
    assert.equal(signedUnprefixed.status, 200)

    // A forged envelope, a changed body or path, an old timestamp and a replay are refused with the same generic 401.
    const rawSig = sign(`/operations/${opPath}`, raw)
    const forgedEnvelope = await call(`/operations/${opPath}`, { ...sign(`/operations/${opPath}`, raw, { env: { ...envelope, org: 'other-org' } }), 'webboxes-org': envelope.org }, raw)
    assert.equal(forgedEnvelope.status, 401)
    assert.equal(await forgedEnvelope.text(), refusedBody)
    const wrongBody = await call(`/operations/${opPath}`, rawSig, JSON.stringify({ ...body, value: 'Andere' }))
    assert.equal(wrongBody.status, 401)
    const wrongMountedPath = await mountedCall('site.overview', sign('/app/operations/site.other', '{}'), '{}')
    assert.equal(wrongMountedPath.status, 401)
    const oldCall = await signedCall(opPath, body, { timestamp: Math.floor(Date.now() / 1000) - 301 })
    assert.equal(oldCall.status, 401)
    assert.equal(await oldCall.text(), refusedBody)
    const callId = randomUUID()
    const firstHeaders = sign(`/operations/${opPath}`, raw, { callId })
    assert.equal((await call(`/operations/${opPath}`, firstHeaders, raw)).status, 200)
    const replay = await call(`/operations/${opPath}`, firstHeaders, raw)
    assert.equal(replay.status, 401)
    assert.equal(await replay.text(), refusedBody)

    // WEBBOXES_ALLOW_UNSIGNED_CALLS=1 accepts an unsigned call only with the envelope org; a partly signed call is still refused.
    process.env.WEBBOXES_ALLOW_UNSIGNED_CALLS = '1'
    try {
      assert.equal((await call(`/operations/${opPath}`, { ...envelopeHeaders }, raw)).status, 200)
      assert.equal((await call(`/operations/${opPath}`, {}, raw)).status, 401)
      const partial = await call(`/operations/${opPath}`, { ...envelopeHeaders, 'webboxes-timestamp': '1' }, raw)
      assert.equal(partial.status, 401)
      const badSignature = await call(`/operations/${opPath}`, { ...envelopeHeaders, 'webboxes-signature': 'v1,bad', 'webboxes-timestamp': String(Math.floor(Date.now() / 1000)), 'webboxes-call-id': randomUUID() }, raw)
      assert.equal(badSignature.status, 401)
      assert.equal((await signedCall(opPath, body)).status, 200)
    } finally {
      delete process.env.WEBBOXES_ALLOW_UNSIGNED_CALLS
    }

    // Signed calls still get their input errors as 400 and the pending proposals cap and size limits hold.
    const badJsonRaw = '{'
    const badJson = await call(`/operations/${opPath}`, sign(`/operations/${opPath}`, badJsonRaw), badJsonRaw)
    assert.equal(badJson.status, 400)
    const badKey = await signedCall('site.get_content', { key: 'nope' })
    assert.equal(badKey.status, 400)
    assert.match(((await badKey.json()) as { error: string }).error, /Unknown content key/)
    await app.root.db.run('DELETE FROM proposals')
    const capBody = { key: 'home.hero.title', locale: 'de', value: 'Kurz', reason: 'viele' }
    for (let index = 0; index < MAX_PENDING_PROPOSALS; index += 1) {
      const res = await signedCall(opPath, capBody)
      assert.equal(res.status, 200, `proposal ${String(index + 1)} is accepted`)
    }
    const over = await signedCall(opPath, capBody)
    assert.equal(over.status, 400)
    assert.match(((await over.json()) as { error: string }).error, /already 50 pending proposals/)
    const pending = await app.root.db.get<{ count: number }>(`SELECT COUNT(*) AS count FROM proposals WHERE status = 'pending'`)
    assert.equal(pending?.count, MAX_PENDING_PROPOSALS)
    await app.root.db.run(`UPDATE proposals SET status = 'rejected' WHERE id = (SELECT id FROM proposals LIMIT 1)`)
    assert.equal((await signedCall(opPath, capBody)).status, 200)
    const tooLong = await signedCall(opPath, { key: 'home.hero.subtitle', locale: 'de', value: 'x'.repeat(20_001) })
    assert.equal(tooLong.status, 400)
    assert.match(((await tooLong.json()) as { error: string }).error, /longer than 20000/)
    const hugeBody = JSON.stringify({ key: 'home.hero.title', locale: 'de', value: 'x'.repeat(65_000) })
    const huge = await call(`/operations/${opPath}`, sign(`/operations/${opPath}`, hugeBody), hugeBody)
    assert.equal(huge.status, 400)
  } finally {
    if (saved.broker === undefined) delete process.env.WEBBOXES_BROKER_URL
    else process.env.WEBBOXES_BROKER_URL = saved.broker
    if (saved.token === undefined) delete process.env.WEBBOXES_BOX_TOKEN
    else process.env.WEBBOXES_BOX_TOKEN = saved.token
    if (saved.ops === undefined) delete process.env.PHYSIO_OPERATIONS_TOKEN
    else process.env.PHYSIO_OPERATIONS_TOKEN = saved.ops
    if (saved.secret === undefined) delete process.env.WEBBOXES_WEBHOOK_SECRET
    else process.env.WEBBOXES_WEBHOOK_SECRET = saved.secret
    if (saved.unsigned === undefined) delete process.env.WEBBOXES_ALLOW_UNSIGNED_CALLS
    else process.env.WEBBOXES_ALLOW_UNSIGNED_CALLS = saved.unsigned
  }
})
