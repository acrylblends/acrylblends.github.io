/**
 * A small SMTP client for the fallback mail provider: plain or STARTTLS connection, AUTH PLAIN (falling back to LOGIN), one message with a text
 * part and an optional .ics attachment. Nothing else (no pool, no retries); a failure rejects with the server's reply.
 */
import { connect as netConnect, type Socket } from 'node:net'
import { connect as tlsConnect } from 'node:tls'
import { randomUUID } from 'node:crypto'

export interface SmtpConfig {
  readonly host: string
  readonly port: number
  readonly secure: boolean
  readonly user: string
  readonly password: string
  readonly from: string
  readonly fromName: string
  readonly helo?: string
}

export interface SmtpMessage {
  readonly to: string
  readonly subject: string
  readonly text: string
  readonly ics?: string
  readonly icsFilename?: string
}

export class SmtpError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SmtpError'
  }
}

interface Response {
  readonly code: number
  readonly text: string
}

class Connection {
  private socket!: Socket
  private buffer = ''
  private lines: string[] = []
  private waiter: { resolve: (response: Response) => void; reject: (error: Error) => void } | undefined
  private closed: Error | undefined

  constructor(timeoutMs: number) {
    this.timeoutMs = timeoutMs
  }
  private readonly timeoutMs: number

  attach(socket: Socket): void {
    this.socket = socket
    socket.setTimeout(this.timeoutMs, () => {
      this.fail(new SmtpError('SMTP: Zeitüberschreitung.'))
      socket.destroy()
    })
    socket.on('data', (chunk: Buffer) => this.onData(chunk.toString('utf8')))
    socket.on('error', (error: Error) => this.fail(new SmtpError(`SMTP-Verbindung: ${error.message}`)))
    socket.on('close', () => this.fail(new SmtpError('SMTP-Verbindung wurde geschlossen.')))
  }

  private fail(error: Error): void {
    if (this.closed === undefined) this.closed = error
    if (this.waiter !== undefined) {
      const waiter = this.waiter
      this.waiter = undefined
      waiter.reject(error)
    }
  }

  private onData(text: string): void {
    this.buffer += text
    let index = this.buffer.indexOf('\n')
    while (index >= 0) {
      const line = this.buffer.slice(0, index).replace(/\r$/, '')
      this.buffer = this.buffer.slice(index + 1)
      this.lines.push(line)
      if (/^\d{3} /.test(line)) {
        const code = Number(line.slice(0, 3))
        const response = { code, text: this.lines.join('\n') }
        this.lines = []
        if (this.waiter !== undefined) {
          const waiter = this.waiter
          this.waiter = undefined
          waiter.resolve(response)
        }
      }
      index = this.buffer.indexOf('\n')
    }
  }

  read(): Promise<Response> {
    if (this.closed !== undefined) return Promise.reject(this.closed)
    return new Promise((resolve, reject) => {
      this.waiter = { resolve, reject }
    })
  }

  async write(text: string): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.socket.write(text, (error: Error | null | undefined) => (error ? reject(new SmtpError(`SMTP senden: ${error.message}`)) : resolve()))
    })
  }

  async command(line: string, expected: readonly number[]): Promise<Response> {
    await this.write(`${line}\r\n`)
    const response = await this.read()
    if (!expected.includes(response.code)) throw new SmtpError(`SMTP ${line.split(' ')[0]}: ${response.text}`)
    return response
  }

  socketOf(): Socket {
    return this.socket
  }

  replaceSocket(socket: Socket): void {
    this.socket.removeAllListeners()
    this.attach(socket)
  }

  destroy(): void {
    try {
      this.socket.destroy()
    } catch {
      // already closed
    }
  }
}

const base64 = (text: string): string => Buffer.from(text, 'utf8').toString('base64')

/** RFC 2047 encoded words for a header value that may contain umlauts. */
function encodeHeader(value: string): string {
  return /^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${base64(value)}?=`
}

function wrapBase64(text: string): string {
  const encoded = base64(text).match(/.{1,76}/g) ?? ['']
  return encoded.join('\r\n')
}

export function buildMimeMessage(config: SmtpConfig, message: SmtpMessage): string {
  const domain = config.from.split('@')[1] ?? 'localhost'
  const headers = [
    `From: ${encodeHeader(config.fromName)} <${config.from}>`,
    `To: <${message.to}>`,
    `Subject: ${encodeHeader(message.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
  ]
  if (message.ics !== undefined) {
    const boundary = `----=_physio_${randomUUID().replaceAll('-', '')}`
    const filename = message.icsFilename ?? 'termin.ics'
    return [
      ...headers,
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: base64',
      '',
      wrapBase64(message.text),
      `--${boundary}`,
      `Content-Type: application/ics; name="${filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${filename}"`,
      '',
      wrapBase64(message.ics),
      `--${boundary}--`,
      '',
    ].join('\r\n')
  }
  return [...headers, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', wrapBase64(message.text), ''].join(
    '\r\n',
  )
}

function dotStuff(message: string): string {
  return message
    .split('\r\n')
    .map((line) => (line.startsWith('.') ? `.${line}` : line))
    .join('\r\n')
}

export async function sendSmtp(config: SmtpConfig, message: SmtpMessage, timeoutMs = 15_000): Promise<void> {
  const connection = new Connection(timeoutMs)
  const open = (): Promise<Socket> =>
    new Promise((resolve, reject) => {
      const socket = config.secure
        ? tlsConnect({ host: config.host, port: config.port, servername: config.host }, () => resolve(socket))
        : netConnect({ host: config.host, port: config.port }, () => resolve(socket))
      socket.once('error', (error: Error) => reject(new SmtpError(`SMTP-Verbindung: ${error.message}`)))
    })

  try {
    connection.attach(await open())
    const greeting = await connection.read()
    if (greeting.code !== 220) throw new SmtpError(`SMTP: ${greeting.text}`)
    const helo = config.helo ?? 'physiotherapy.local'
    const ehlo = await connection.command(`EHLO ${helo}`, [250])
    if (!config.secure && /STARTTLS/i.test(ehlo.text)) {
      await connection.command('STARTTLS', [220])
      const raw = connection.socketOf()
      raw.removeAllListeners()
      const upgraded = await new Promise<Socket>((resolve, reject) => {
        const tls = tlsConnect({ socket: raw, servername: config.host }, () => resolve(tls))
        tls.once('error', (error: Error) => reject(new SmtpError(`SMTP STARTTLS: ${error.message}`)))
      })
      connection.replaceSocket(upgraded)
      await connection.command(`EHLO ${helo}`, [250])
    }
    if (config.user !== '') {
      const plain = await connection.command(`AUTH PLAIN ${base64(`\0${config.user}\0${config.password}`)}`, [235, 503, 504, 535])
      if (plain.code !== 235 && plain.code !== 503) {
        await connection.command('AUTH LOGIN', [334])
        await connection.command(base64(config.user), [334])
        await connection.command(base64(config.password), [235])
      }
    }
    await connection.command(`MAIL FROM:<${config.from}>`, [250])
    await connection.command(`RCPT TO:<${message.to}>`, [250, 251])
    await connection.command('DATA', [354])
    await connection.write(`${dotStuff(buildMimeMessage(config, message))}\r\n.\r\n`)
    const accepted = await connection.read()
    if (accepted.code !== 250) throw new SmtpError(`SMTP DATA: ${accepted.text}`)
    await connection.write('QUIT\r\n').catch(() => undefined)
  } finally {
    connection.destroy()
  }
}
