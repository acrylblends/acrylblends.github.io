/**
 * Legal: cookie consent (essential storage only by default; external media off until the visitor agrees) and the facts the imprint and privacy
 * pages need. The pages themselves are rendered by the website plugin, which asks this service for the consent state.
 */

export const CONSENT_COOKIE = 'consent'
/** Version of the stored choice, so a changed cookie policy can ask again. */
export const CONSENT_VERSION = 'v1'
export const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 180

export interface Consent {
  /** True when the visitor has made a choice (the cookie is present). */
  readonly decided: boolean
  /** External media: the YouTube hero video and the OpenStreetMap map. Off unless the visitor agreed. */
  readonly externalMedia: boolean
}

export const NO_CONSENT: Consent = { decided: false, externalMedia: false }

export function encodeConsent(consent: { readonly externalMedia: boolean }): string {
  return `${CONSENT_VERSION}-${consent.externalMedia ? '1' : '0'}`
}

/** Parses a Cookie header value of the consent cookie. */
export function decodeConsent(raw: string | undefined): Consent {
  if (raw === undefined) return NO_CONSENT
  const value = raw.trim()
  if (value === `${CONSENT_VERSION}-1`) return { decided: true, externalMedia: true }
  if (value === `${CONSENT_VERSION}-0`) return { decided: true, externalMedia: false }
  return NO_CONSENT
}

/** Reads one cookie from a Cookie header without the framework's request context. */
export function cookieValue(cookieHeader: string | null | undefined, name: string): string | undefined {
  if (cookieHeader === null || cookieHeader === undefined || cookieHeader === '') return undefined
  for (const part of cookieHeader.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim())
      } catch {
        return part.slice(index + 1).trim()
      }
    }
  }
  return undefined
}

export class LegalService {
  readonly cookieName = CONSENT_COOKIE
  readonly maxAge = CONSENT_MAX_AGE_SECONDS

  consentFrom(cookieHeader: string | null | undefined): Consent {
    return decodeConsent(cookieValue(cookieHeader, CONSENT_COOKIE))
  }

  /** Whether external media (YouTube video, OpenStreetMap map) may load for this request. */
  externalMediaAllowed(cookieHeader: string | null | undefined): boolean {
    return this.consentFrom(cookieHeader).externalMedia
  }

  encode(choice: { readonly externalMedia: boolean }): string {
    return encodeConsent(choice)
  }

  /** Only same-site relative paths are accepted as a redirect target after saving the choice. */
  safeRedirect(target: unknown, fallback = '/'): string {
    const value = typeof target === 'string' ? target.trim() : ''
    if (value === '' || !value.startsWith('/') || value.startsWith('//') || value.includes('\r') || value.includes('\n')) return fallback
    return value
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    legal: LegalService
  }
}

import type { Context } from '@deepseek-ai/cordis'

export const name = 'legal'
export const inject = []

export function apply(ctx: Context): void {
  ctx.provide('legal', new LegalService())
}
