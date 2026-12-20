/**
 * Box access: who may do an admin-only action inside a WebBoxes.ai box. On the platform `permissions.may(request, 'box.admin')`
 * asks the platform whether the person behind the request may administer this box; `@acryldev/webboxes-kit` does the protocol and
 * fails closed. Locally (not a box) `may` is always false: the admin session cookie decides there, because the local kit provider
 * would answer true for everyone.
 */
import type { Context } from '@deepseek-ai/cordis'
import { createKit } from '@acryldev/webboxes-kit'

export const BOX_ADMIN = 'box.admin'

export interface BoxService {
  /** True when the environment is a WebBoxes box: both the broker URL and the box token are present. */
  inBox(env?: Readonly<Record<string, string | undefined>>): boolean
  /** Asks the platform whether the person proved on this request may do `permission`; false outside a box or on any failure. */
  may(request: Request, permission?: string): Promise<boolean>
}

export class PlatformBox implements BoxService {
  inBox(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
    return (env.WEBBOXES_BROKER_URL ?? '').trim() !== '' && (env.WEBBOXES_BOX_TOKEN ?? '').trim() !== ''
  }

  async may(request: Request, permission: string = BOX_ADMIN): Promise<boolean> {
    const env = process.env
    if (!this.inBox(env)) return false
    try {
      const kit = createKit({ env })
      return await kit.permissions.may(request, permission)
    } catch {
      return false
    }
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    box: BoxService
  }
}

export const name = 'box'
export const inject = [] as const

export function apply(ctx: Context): void {
  ctx.provide('box', new PlatformBox())
}
