import type { Context } from '@deepseek-ai/cordis'
import { Acryl } from '../plugins/router/src/index.ts'

/** The path the ACRYL frame mounts the app at (`npm run dev`); the app's own server keeps the root. */
export const FRAME_MOUNT_PREFIX = '/app'

/** The app's health route. Every page belongs to a feature plugin with its own row in blend.yaml. */
export const routes = {
  name: 'routes',
  inject: ['router'],
  apply(ctx: Context, options: { prefix?: string } = {}) {
    const prefix = options.prefix ?? ''
    ctx.router.route(prefix === '' ? '/' : prefix, new Acryl().get('/health', (c) => c.json({ ok: true })))
  },
}
