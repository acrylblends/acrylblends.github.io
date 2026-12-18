/** Auth: team accounts with scrypt password hashes and database-backed session tokens (the httpOnly cookie itself is the admin plugin's). */
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@acryldev/blends/cordis/db'
import type { Db } from '@acryldev/blends/db'

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>

export const SESSION_COOKIE = 'sid'
export const SESSION_DAYS = 30

export type Role = 'admin' | 'staff'

export interface User {
  readonly id: number
  readonly email: string
  readonly name: string
  readonly role: Role
  readonly createdAt: string
}

interface UserRow {
  id: number
  email: string
  name: string
  role: string
  password_hash: string
  created_at: string
}

const toUser = (row: Omit<UserRow, 'password_hash'>): User => ({
  id: row.id,
  email: row.email,
  name: row.name,
  role: row.role === 'admin' ? 'admin' : 'staff',
  createdAt: row.created_at,
})

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scryptAsync(password, salt, 64)
  return `${salt.toString('hex')}:${key.toString('hex')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(':')
  if (!salt || !key) return false
  const expected = Buffer.from(key, 'hex')
  const actual = await scryptAsync(password, Buffer.from(salt, 'hex'), expected.length)
  return timingSafeEqual(actual, expected)
}

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/

export type AuthErrorCode = 'invalid' | 'duplicate'

export class AuthError extends Error {
  readonly code: AuthErrorCode
  constructor(code: AuthErrorCode, message: string) {
    super(message)
    this.name = 'AuthError'
    this.code = code
  }
}

export class AuthService {
  private readonly db: Db

  constructor(db: Db) {
    this.db = db
  }

  async listUsers(): Promise<User[]> {
    const rows = await this.db.all<Omit<UserRow, 'password_hash'>>('SELECT id, email, name, role, created_at FROM users ORDER BY id')
    return rows.map(toUser)
  }

  async userCount(): Promise<number> {
    const row = await this.db.get<{ count: number }>('SELECT COUNT(*) AS count FROM users')
    return row?.count ?? 0
  }

  async createUser(input: { email: unknown; password: unknown; name?: unknown; role?: Role }): Promise<User> {
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
    const password = typeof input.password === 'string' ? input.password : ''
    const name = typeof input.name === 'string' ? input.name.trim().slice(0, 100) : ''
    if (email.length > 200 || !EMAIL.test(email)) throw new AuthError('invalid', 'Bitte eine gültige E-Mail-Adresse eingeben.')
    if (password.length < 8) throw new AuthError('invalid', 'Das Passwort braucht mindestens 8 Zeichen.')
    if (password.length > 200) throw new AuthError('invalid', 'Das Passwort ist zu lang.')
    const existing = await this.db.get<{ id: number }>('SELECT id FROM users WHERE email = ?', email)
    if (existing !== undefined) throw new AuthError('duplicate', 'Diese E-Mail-Adresse ist bereits registriert.')
    const role: Role = input.role === 'admin' ? 'admin' : 'staff'
    const row = await this.db.get<Omit<UserRow, 'password_hash'>>(
      `INSERT INTO users (email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)
       RETURNING id, email, name, role, created_at`,
      email,
      name,
      await hashPassword(password),
      role,
      new Date().toISOString(),
    )
    return toUser(row!)
  }

  async verifyLogin(email: unknown, password: unknown): Promise<User | undefined> {
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
    if (cleanEmail === '' || typeof password !== 'string' || password === '') return undefined
    const row = await this.db.get<UserRow>('SELECT * FROM users WHERE email = ?', cleanEmail)
    if (row === undefined) return undefined
    if (!(await verifyPassword(password, row.password_hash))) return undefined
    return toUser(row)
  }

  async startSession(userId: number, now: Date = new Date()): Promise<string> {
    const token = randomBytes(32).toString('hex')
    const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 3_600_000).toISOString()
    await this.db.run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', token, userId, expiresAt)
    return token
  }

  async userFor(token: string | undefined, now: Date = new Date()): Promise<User | undefined> {
    if (token === undefined || token === '' || token.length > 200) return undefined
    const row = await this.db.get<Omit<UserRow, 'password_hash'>>(
      `SELECT users.id, users.email, users.name, users.role, users.created_at
       FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.token = ? AND sessions.expires_at > ?`,
      token,
      now.toISOString(),
    )
    return row === undefined ? undefined : toUser(row)
  }

  async endSession(token: string): Promise<void> {
    await this.db.run('DELETE FROM sessions WHERE token = ?', token)
  }

  async updatePassword(userId: number, password: unknown): Promise<void> {
    if (typeof password !== 'string' || password.length < 8) throw new AuthError('invalid', 'Das Passwort braucht mindestens 8 Zeichen.')
    await this.db.run('UPDATE users SET password_hash = ? WHERE id = ?', await hashPassword(password), userId)
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    auth: AuthService
  }
}

export const name = 'auth'
export const inject = ['db']

export function apply(ctx: Context): void {
  ctx.provide('auth', new AuthService(ctx.db))
}
