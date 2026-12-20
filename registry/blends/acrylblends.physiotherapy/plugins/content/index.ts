/** Content: every public text in German and English, seeded from the catalog with the demo practice. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@acryldev/blends/cordis/db'
import { ContentService } from './service.ts'

export * from './catalog.ts'
export { ContentService } from './service.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    content: ContentService
  }
}

export const name = 'content'
export const inject = ['db']

export async function apply(ctx: Context): Promise<void> {
  const content = new ContentService(ctx.db)
  await content.init()
  ctx.provide('content', content)
}
