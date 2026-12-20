/** Booking: free slots worked out from staff schedules, breaks and blocks, and the booking lifecycle with patient emails. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@acryldev/blends/cordis/db'
import type {} from '../mail/index.ts'
import type {} from '../practice/index.ts'
import type {} from '../series/index.ts'
import { seedDemoBookings } from './seed.ts'
import { BookingService } from './service.ts'

export * from './domain.ts'
export * from './service.ts'
export * from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    booking: BookingService
  }
}

export const name = 'booking'
export const inject = ['db', 'practice', 'mail', 'series']

export async function apply(ctx: Context): Promise<void> {
  const booking = new BookingService(ctx.db, ctx.practice, ctx.mail, ctx.series)
  await seedDemoBookings(ctx.db, ctx.practice)
  ctx.provide('booking', booking)
}
