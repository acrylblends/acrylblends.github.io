/** The content service: every public text in German and English, seeded from the catalog and read by the website. */
import type { Db } from '@acryldev/blends/db'
import { CATALOG, catalogEntry } from './catalog.ts'

export type ContentLocale = 'de' | 'en'

const LOCALES: readonly ContentLocale[] = ['de', 'en']

export class ContentService {
  private readonly db: Db

  constructor(db: Db) {
    this.db = db
  }

  /** Seeds every catalog key that is not in the database yet. Existing edits are never overwritten. */
  async init(now: Date = new Date()): Promise<void> {
    const stamp = now.toISOString()
    await this.db.transaction(async (tx) => {
      for (const entry of CATALOG) {
        for (const locale of LOCALES) {
          await tx.run(
            `INSERT OR IGNORE INTO content (key, locale, value, updated_at, published_at) VALUES (?, ?, ?, ?, ?)`,
            entry.key,
            locale,
            entry[locale],
            stamp,
            stamp,
          )
        }
      }
    })
  }

  /** The published text of a key in a locale, falling back to the other locale and then to the catalog default. */
  async text(key: string, locale: ContentLocale): Promise<string> {
    const row = await this.db.get<{ value: string }>('SELECT value FROM content WHERE key = ? AND locale = ?', key, locale)
    if (row !== undefined) return row.value
    const other = await this.db.get<{ value: string }>('SELECT value FROM content WHERE key = ? AND locale = ?', key, locale === 'de' ? 'en' : 'de')
    if (other !== undefined) return other.value
    const entry = catalogEntry(key)
    return entry === undefined ? key : entry[locale]
  }

  /** Every published text of a locale, keyed; catalog defaults fill any key the database lacks. */
  async all(locale: ContentLocale): Promise<Record<string, string>> {
    const rows = await this.db.all<{ key: string; value: string }>('SELECT key, value FROM content WHERE locale = ?', locale)
    const values: Record<string, string> = {}
    for (const entry of CATALOG) values[entry.key] = entry[locale]
    for (const row of rows) values[row.key] = row.value
    return values
  }

  /** Sets a published text. The admin content editor and the agent approval flow use this once they are built. */
  async set(key: string, locale: ContentLocale, value: string): Promise<void> {
    if (typeof key !== 'string' || key.trim() === '' || key.length > 120) throw new Error('Ungültiger Textschlüssel.')
    if (typeof value !== 'string' || value.length > 20_000) throw new Error('Der Text ist zu lang.')
    const stamp = new Date().toISOString()
    await this.db.run(
      `INSERT INTO content (key, locale, value, updated_at, published_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(key, locale) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, published_at = excluded.published_at`,
      key,
      locale,
      value,
      stamp,
      stamp,
    )
  }
}
