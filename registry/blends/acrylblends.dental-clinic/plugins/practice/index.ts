/** The practice: opening hours, closures, staff schedules and breaks, blocked times, treatments and practice settings. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@acryldev/blends/cordis/db'
import { PracticeService } from './service.ts'

export * from './types.ts'
export { PracticeService } from './service.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    practice: PracticeService
  }
}

export const name = 'practice'
export const inject = ['db']

export async function apply(ctx: Context): Promise<void> {
  const practice = new PracticeService(ctx.db)
  await practice.init()
  ctx.provide('practice', practice)
}
