/**
 * Mail: patient emails in German and English with a calendar file. Providers, in order: the WebBoxes mail connector when the box has a broker
 * credential (WEBBOXES_BROKER_URL and WEBBOXES_BOX_TOKEN; Gmail allowed for the box with "may send"), SMTP from the environment when a host is
 * configured, otherwise the local outbox. Every mail is recorded in `mail_outbox` with its provider and status; nothing leaves the machine in
 * the outbox.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@acryldev/blends/cordis/db'
import type { Db } from '@acryldev/blends/db'
import { sendSmtp, type SmtpConfig, type SmtpMessage } from './smtp.ts'
import { renderBookingMail, type BookingMailInput, type RenderedMail } from './templates.ts'


export * from './ics.ts'
export * from './templates.ts'

export type MailProviderKind = 'webboxes' | 'smtp' | 'outbox'

export interface SendInput {
  readonly to: string
  readonly subject: string
  readonly text: string
  readonly ics?: string
  readonly icsFilename?: string
  readonly kind?: string
}

export interface SendResult {
  readonly provider: MailProviderKind
  readonly status: 'sent' | 'failed' | 'outbox'
  readonly error?: string
}

type Env = Record<string, string | undefined>

const envText = (env: Env, ...names: string[]): string => {
  for (const name of names) {
    const value = env[name]?.trim()
    if (value !== undefined && value !== '') return value
  }
  return ''
}

/** Which provider the environment selects right now. */
export function providerOf(env: Env = process.env): MailProviderKind {
  if (envText(env, 'WEBBOXES_BROKER_URL') !== '' && envText(env, 'WEBBOXES_BOX_TOKEN') !== '') return 'webboxes'
  if (envText(env, 'SMTP_HOST', 'EMAIL_HOST') !== '') return 'smtp'
  return 'outbox'
}

function smtpConfigOf(env: Env): SmtpConfig {
  const host = envText(env, 'SMTP_HOST', 'EMAIL_HOST')
  const secure = /^(1|true|yes)$/i.test(envText(env, 'SMTP_SECURE', 'EMAIL_SECURE')) || envText(env, 'SMTP_PORT', 'EMAIL_PORT') === '465'
  const port = Number(envText(env, 'SMTP_PORT', 'EMAIL_PORT') || (secure ? '465' : '587'))
  return {
    host,
    port: Number.isInteger(port) && port > 0 ? port : secure ? 465 : 587,
    secure,
    user: envText(env, 'SMTP_USER', 'SMTP_USERNAME', 'EMAIL_USER', 'EMAIL_USERNAME'),
    password: envText(env, 'SMTP_PASSWORD', 'SMTP_PASS', 'EMAIL_PASSWORD', 'EMAIL_PASS'),
    from: envText(env, 'SMTP_FROM', 'EMAIL_SENDER', 'SMTP_FROM_ADDRESS'),
    fromName: envText(env, 'SMTP_FROM_NAME', 'EMAIL_SENDER_NAME') || 'Zahnarztpraxis',
  }
}

export class MailService {
  private readonly db: Db

  constructor(db: Db) {
    this.db = db
  }

  provider(): MailProviderKind {
    return providerOf()
  }

  render(input: BookingMailInput): RenderedMail {
    return renderBookingMail(input)
  }

  async send(input: SendInput, env: Env = process.env): Promise<SendResult> {
    const provider = providerOf(env)
    let status: 'sent' | 'failed' | 'outbox' = 'outbox'
    let error = ''

    if (provider === 'webboxes') {
      try {
        const broker = envText(env, 'WEBBOXES_BROKER_URL').replace(/\/+$/, '')
        const token = envText(env, 'WEBBOXES_BOX_TOKEN')
        const boxId = /^wbx_box_([0-9a-f-]{36})_/.exec(token)?.[1]
        if (boxId === undefined) throw new Error('WEBBOXES_BOX_TOKEN ist kein Box-Token.')
        const response = await fetch(`${broker}/${boxId}/mail`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          body: JSON.stringify({ to: input.to, subject: input.subject.slice(0, 200), text: input.text.slice(0, 19_500) }),
          signal: AbortSignal.timeout(15_000),
        })
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        if (!response.ok) throw new Error(`WebBoxes ${String(response.status)}: ${body.error ?? 'Versand fehlgeschlagen'}`)
        status = 'sent'
      } catch (cause) {
        status = 'failed'
        error = cause instanceof Error ? cause.message : String(cause)
      }
    } else if (provider === 'smtp') {
      try {
        const config = smtpConfigOf(env)
        if (config.from === '') throw new Error('SMTP_FROM oder EMAIL_SENDER fehlt.')
        const message: SmtpMessage = {
          to: input.to,
          subject: input.subject,
          text: input.text,
          ...(input.ics === undefined ? {} : { ics: input.ics, icsFilename: input.icsFilename ?? 'termin.ics' }),
        }
        await sendSmtp(config, message)
        status = 'sent'
      } catch (cause) {
        status = 'failed'
        error = cause instanceof Error ? cause.message : String(cause)
      }
    }

    await this.db.run(
      `INSERT INTO mail_outbox (created_at, kind, recipient, subject, text, ics, provider, status, error)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      new Date().toISOString(),
      input.kind ?? '',
      input.to,
      input.subject,
      input.text,
      input.ics ?? null,
      provider,
      status,
      error,
    )
    return error === '' ? { provider, status } : { provider, status, error }
  }

  async bookingMail(input: BookingMailInput): Promise<SendResult> {
    const rendered = renderBookingMail(input)
    return this.send({
      to: input.patientEmail,
      subject: rendered.subject,
      text: rendered.text,
      ics: rendered.ics,
      icsFilename: `termin-${input.reference}.ics`,
      kind: input.kind,
    })
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    mail: MailService
  }
}

export const name = 'mail'
export const inject = ['db']

export function apply(ctx: Context): void {
  ctx.provide('mail', new MailService(ctx.db))
}
