/**
 * Reminders: the time-driven pass every minute and on start. It releases unanswered requests whose hold ran out (with an email to the patient)
 * and sends the day-before reminder for confirmed appointments. The work itself is `ctx.booking.tick(now)`, so tests call it with a fixed time.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '../booking/index.ts'

export const name = 'reminders'
export const inject = ['booking']

const DEFAULT_INTERVAL_MS = 60_000

export function apply(ctx: Context): void {
  const configured = Number(process.env.REMINDER_INTERVAL_MS ?? '')
  const intervalMs = Number.isFinite(configured) && configured >= 1000 ? configured : DEFAULT_INTERVAL_MS
  const run = (): void => {
    void ctx.booking.tick(new Date()).catch((error: unknown) => {
      console.error('reminders: pass failed:', error)
    })
  }
  ctx.effect(() => {
    run()
    const timer = setInterval(run, intervalMs)
    timer.unref()
    return () => clearInterval(timer)
  }, 'reminders: tick')
}
