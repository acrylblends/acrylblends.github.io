/** Series: treatment series on a prescription, the remaining-sessions count and the private prescription file. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@acryldev/blends/cordis/db'
import type {} from '@acryldev/instance'
import { SeriesService } from './service.ts'

export * from './service.ts'
export * from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    series: SeriesService
  }
}

export const name = 'series'
export const inject = ['db', 'appInstance']

export async function apply(ctx: Context): Promise<void> {
  const series = new SeriesService(ctx.db, ctx.appInstance.home)
  await series.init()
  ctx.provide('series', series)
}
