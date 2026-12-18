import assert from 'node:assert/strict'
import { test } from 'node:test'
import { signCall, verifyCall } from '../plugins/agent-tools/call-signature.ts'

// The shared TD-013 test vector from the verifier's header (webboxes.ai app/apps/web/src/lib/broker/call-signature.ts).
const SECRET = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY='
const CALL_ID = 'call-7f3a9c21-5d2e-4b6a-9c8f-1a2b3c4d5e6f'
const TIMESTAMP = 1797590400
const PATH = '/operations/deals.create'
const BODY = '{"amount":12}'
const ENVELOPE = { org: 'org-1', callerBox: 'box-1', person: 'user-1', rule: 'rule-1' }
const SIGNATURE = 'v1,iE4oHrDVS9+DRwa+yfSP2nd4pQ/Mb1tt6UKSNictzos='
const ENVELOPE_HEADERS = { 'webboxes-org': 'org-1', 'webboxes-caller-box': 'box-1', 'webboxes-person': 'user-1', 'webboxes-rule': 'rule-1' }

test('the copied verifier reproduces and accepts the shared TD-013 vector', () => {
  const headers = signCall({ secret: Buffer.from(SECRET, 'base64'), callId: CALL_ID, timestamp: TIMESTAMP, method: 'POST', path: PATH, body: BODY, envelope: ENVELOPE })
  assert.deepEqual(headers, {
    'webboxes-signature': SIGNATURE,
    'webboxes-timestamp': String(TIMESTAMP),
    'webboxes-call-id': CALL_ID,
  })
  const verified = verifyCall({ secret: SECRET, headers: { ...headers, ...ENVELOPE_HEADERS }, method: 'POST', path: PATH, body: BODY, now: TIMESTAMP })
  assert.deepEqual(verified, { ok: true, envelope: ENVELOPE, callId: CALL_ID })
  // Header names in any case, and a changed envelope or an old timestamp are refused.
  const upper = verifyCall({ secret: SECRET, headers: { 'WEBBOXES-SIGNATURE': SIGNATURE, 'WEBBOXES-TIMESTAMP': String(TIMESTAMP), 'WEBBOXES-CALL-ID': CALL_ID, ...ENVELOPE_HEADERS }, method: 'POST', path: PATH, body: BODY, now: TIMESTAMP })
  assert.equal(upper.ok, true)
  const forged = verifyCall({ secret: SECRET, headers: { ...headers, ...ENVELOPE_HEADERS, 'webboxes-org': 'org-2' }, method: 'POST', path: PATH, body: BODY, now: TIMESTAMP })
  assert.deepEqual(forged, { ok: false, reason: 'bad_signature' })
  const old = verifyCall({ secret: SECRET, headers: { ...headers, ...ENVELOPE_HEADERS }, method: 'POST', path: PATH, body: BODY, now: TIMESTAMP + 301 })
  assert.deepEqual(old, { ok: false, reason: 'too_old' })
})
