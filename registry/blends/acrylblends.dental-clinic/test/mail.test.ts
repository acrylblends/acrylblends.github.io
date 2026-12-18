import assert from 'node:assert/strict'
import { createServer as createHttpServer } from 'node:http'
import { createServer as createNetServer, type Server, type Socket } from 'node:net'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { booted } from './support.ts'

type App = Awaited<ReturnType<typeof booted>>

const ENV_KEYS = ['WEBBOXES_BROKER_URL', 'WEBBOXES_BOX_TOKEN', 'SMTP_HOST', 'EMAIL_HOST', 'SMTP_PORT', 'EMAIL_PORT', 'SMTP_SECURE', 'EMAIL_SECURE', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_FROM_NAME', 'EMAIL_SENDER'] as const

async function withEnv<T>(values: Partial<Record<(typeof ENV_KEYS)[number], string>>, run: () => Promise<T>): Promise<T> {
  const saved: Record<string, string | undefined> = {}
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key]
    delete process.env[key]
  }
  Object.assign(process.env, values)
  try {
    return await run()
  } finally {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key]
      else process.env[key] = saved[key]
    }
  }
}

async function lastOutbox(app: App): Promise<{ provider: string; status: string; error: string; recipient: string; ics: string | null }> {
  return (await app.root.db.get<{ provider: string; status: string; error: string; recipient: string; ics: string | null }>(
    'SELECT provider, status, error, recipient, ics FROM mail_outbox ORDER BY id DESC LIMIT 1',
  ))!
}

test('the default outbox records every mail and sends nothing', async () => {
  const app = await booted()
  await app.root.db.run('DELETE FROM mail_outbox')
  await withEnv({}, async () => {
    assert.equal(app.root.mail.provider(), 'outbox')
    const result = await app.root.mail.send({ to: 'patient@example.com', subject: 'Hallo', text: 'Guten Tag', ics: 'BEGIN:VCALENDAR', kind: 'test' })
    assert.deepEqual(result, { provider: 'outbox', status: 'outbox' })
    const row = await lastOutbox(app)
    assert.equal(row.provider, 'outbox')
    assert.equal(row.status, 'outbox')
    assert.equal(row.recipient, 'patient@example.com')
    assert.equal(row.ics, 'BEGIN:VCALENDAR')
  })
})

test('the WebBoxes mail connector is called with the box credential when a box has the broker environment', async () => {
  const app = await booted()
  await app.root.db.run('DELETE FROM mail_outbox')
  const boxId = randomUUID()
  const token = `wbx_box_${boxId}_secretpart`
  const requests: Array<{ url: string; auth: string; body: Record<string, string> }> = []
  let answer: { status: number; body: Record<string, unknown> } = { status: 200, body: { sent: true, to: 'patient@example.com' } }
  const server = createHttpServer(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req as AsyncIterable<Buffer>) chunks.push(chunk)
    requests.push({
      url: req.url ?? '',
      auth: req.headers.authorization ?? '',
      body: JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, string>,
    })
    res.writeHead(answer.status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(answer.body))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const port = (server.address() as { port: number }).port
  try {
    await withEnv(
      { WEBBOXES_BROKER_URL: `http://127.0.0.1:${String(port)}/api/boxes`, WEBBOXES_BOX_TOKEN: token },
      async () => {
        assert.equal(app.root.mail.provider(), 'webboxes')
        const sent = await app.root.mail.send({ to: 'patient@example.com', subject: 'Terminbestätigung', text: 'Guten Tag', kind: 'confirmed' })
        assert.deepEqual(sent, { provider: 'webboxes', status: 'sent' })
        assert.equal(requests.length, 1)
        assert.equal(requests[0]!.url, `/api/boxes/${boxId}/mail`)
        assert.equal(requests[0]!.auth, `Bearer ${token}`)
        assert.equal(requests[0]!.body.to, 'patient@example.com')
        assert.equal(requests[0]!.body.subject, 'Terminbestätigung')
        assert.equal(requests[0]!.body.text, 'Guten Tag')
        assert.equal((await lastOutbox(app)).status, 'sent')

        answer = { status: 403, body: { error: 'This box may not send mail.' } }
        const refused = await app.root.mail.send({ to: 'patient@example.com', subject: 'X', text: 'Y', kind: 'confirmed' })
        assert.equal(refused.provider, 'webboxes')
        assert.equal(refused.status, 'failed')
        assert.match(refused.error ?? '', /403/)
        const row = await lastOutbox(app)
        assert.equal(row.status, 'failed')
        assert.match(row.error, /403/)
      },
    )
  } finally {
    server.close()
  }
})

interface CapturedMail {
  from: string
  to: string[]
  data: string
}

function fakeSmtp(): { server: Server; port: Promise<number>; captured: CapturedMail[]; close: () => void } {
  const captured: CapturedMail[] = []
  const server = createNetServer((socket: Socket) => {
    let buffer = ''
    let inData = false
    let data = ''
    let from = ''
    const to: string[] = []
    socket.write('220 localhost ESMTP\r\n')
    socket.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8')
      let index = buffer.indexOf('\r\n')
      while (index >= 0) {
        const line = buffer.slice(0, index)
        buffer = buffer.slice(index + 2)
        index = buffer.indexOf('\r\n')
        if (inData) {
          if (line === '.') {
            inData = false
            captured.push({ from, to: [...to], data })
            data = ''
            from = ''
            to.length = 0
            socket.write('250 OK queued\r\n')
          } else {
            data += `${line.startsWith('..') ? line.slice(1) : line}\r\n`
          }
          continue
        }
        if (line.startsWith('EHLO')) socket.write('250-localhost\r\n250-AUTH PLAIN LOGIN\r\n250 SIZE 10485760\r\n')
        else if (line.startsWith('AUTH PLAIN')) {
          const encoded = line.slice('AUTH PLAIN '.length)
          const decoded = Buffer.from(encoded, 'base64').toString('utf8')
          socket.write(decoded === '\0smtpuser\0smtppass' ? '235 Authenticated\r\n' : '535 Bad credentials\r\n')
        } else if (line.startsWith('MAIL FROM:')) {
          from = line.slice('MAIL FROM:'.length).replace(/[<>]/g, '')
          socket.write('250 OK\r\n')
        } else if (line.startsWith('RCPT TO:')) {
          to.push(line.slice('RCPT TO:'.length).replace(/[<>]/g, ''))
          socket.write('250 OK\r\n')
        } else if (line === 'DATA') {
          inData = true
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n')
        } else if (line === 'QUIT') {
          socket.write('221 Bye\r\n')
          socket.end()
        } else socket.write('250 OK\r\n')
      }
    })
    socket.on('error', () => undefined)
  })
  return {
    server,
    port: new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as { port: number }).port))),
    captured,
    close: () => server.close(),
  }
}

test('the SMTP fallback sends the text and the calendar file as an attachment', async () => {
  const app = await booted()
  await app.root.db.run('DELETE FROM mail_outbox')
  const smtp = fakeSmtp()
  const port = await smtp.port
  try {
    await withEnv(
      {
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(port),
        SMTP_SECURE: 'false',
        SMTP_USER: 'smtpuser',
        SMTP_PASSWORD: 'smtppass',
        SMTP_FROM: 'ordination@praxis-muster.example',
        SMTP_FROM_NAME: 'Zahnarztpraxis Dr. Muster',
      },
      async () => {
        assert.equal(app.root.mail.provider(), 'smtp')
        const ics = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n'
        const result = await app.root.mail.send({ to: 'patient@example.com', subject: 'Terminbestätigung für Sie', text: 'Guten Tag, Ihr Termin ist bestätigt.', ics, icsFilename: 'termin-DM-ABC234.ics', kind: 'confirmed' })
        assert.deepEqual(result, { provider: 'smtp', status: 'sent' })
        assert.equal(smtp.captured.length, 1)
        const mail = smtp.captured[0]!
        assert.equal(mail.from, 'ordination@praxis-muster.example')
        assert.deepEqual(mail.to, ['patient@example.com'])
        assert.match(mail.data, /Subject: =\?UTF-8\?B\?/)
        assert.match(mail.data, /multipart\/mixed/)
        assert.match(mail.data, /application\/ics; name="termin-DM-ABC234\.ics"/)
        const textPart = Buffer.from('Guten Tag, Ihr Termin ist bestätigt.', 'utf8').toString('base64')
        const icsPart = Buffer.from(ics, 'utf8').toString('base64').slice(0, 20)
        assert.ok(mail.data.includes(textPart.slice(0, 20)), 'the text body is in the message')
        assert.ok(mail.data.includes(icsPart), 'the calendar is attached')
        assert.equal((await lastOutbox(app)).status, 'sent')
      },
    )
  } finally {
    smtp.close()
  }
})

test('SMTP with wrong credentials fails and records the error in the outbox', async () => {
  const app = await booted()
  await app.root.db.run('DELETE FROM mail_outbox')
  const smtp = fakeSmtp()
  const port = await smtp.port
  try {
    await withEnv(
      {
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(port),
        SMTP_SECURE: 'false',
        SMTP_USER: 'smtpuser',
        SMTP_PASSWORD: 'wrongpass',
        SMTP_FROM: 'ordination@praxis-muster.example',
      },
      async () => {
        const result = await app.root.mail.send({ to: 'patient@example.com', subject: 'Test', text: 'Text', kind: 'test' })
        assert.equal(result.provider, 'smtp')
        assert.equal(result.status, 'failed')
        const row = await lastOutbox(app)
        assert.equal(row.status, 'failed')
        assert.match(row.error, /AUTH LOGIN|535|SMTP/)
      },
    )
  } finally {
    smtp.close()
  }
})
