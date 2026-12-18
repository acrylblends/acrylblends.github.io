/** Auth: team accounts with scrypt password hashes and database-backed session tokens (the httpOnly cookie itself is the admin plugin's). */
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@acryldev/blends/cordis/db'
import type {} from '@acryldev/instance'
import type { Db } from '@acryldev/blends/db'

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>

export const SESSION_COOKIE = 'sid'
export const SESSION_DAYS = 30
/** Wrong first-run setup tries before the setup form locks for a while. */
export const SETUP_MAX_ATTEMPTS = 5
export const SETUP_LOCK_MS = 15 * 60 * 1000
/** How long an emailed password reset link stays valid. */
export const PASSWORD_RESET_MINUTES = 30
/** A second reset mail for the same account is not sent within this window. */
export const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000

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

export type AuthErrorCode = 'invalid' | 'duplicate' | 'reset'

export class AuthError extends Error {
  readonly code: AuthErrorCode
  constructor(code: AuthErrorCode, message: string) {
    super(message)
    this.name = 'AuthError'
    this.code = code
  }
}

export type SetupErrorCode = 'already' | 'locked' | 'wrong' | 'unavailable'

export class SetupError extends Error {
  readonly code: SetupErrorCode
  readonly retryAfterSeconds: number | undefined
  constructor(code: SetupErrorCode, message: string, retryAfterSeconds?: number) {
    super(message)
    this.name = 'SetupError'
    this.code = code
    this.retryAfterSeconds = retryAfterSeconds
  }
}

const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex')

interface SetupState {
  readonly hash: string
  readonly source: 'generated' | 'env'
  readonly createdAt: string
}

export class AuthService {
  private readonly db: Db
  private readonly home: string | undefined
  private readonly root: string | undefined
  private setupAttempts = 0
  private setupLockedUntil = 0
  private setupBusy = false

  constructor(db: Db, home?: string, root?: string) {
    this.db = db
    this.home = home
    this.root = root
  }

  private setupHashFile(): string | undefined {
    return this.home === undefined ? undefined : join(this.home, 'setup-code.json')
  }

  /** Where the plain code file is written: the app home, and on a WebBoxes box also the top of the box's files (box_file_read cannot reach .home). */
  private setupPlainFiles(): string[] {
    const files: string[] = []
    if (this.home !== undefined) files.push(join(this.home, 'SETUP-CODE.txt'))
    const inBox = (process.env.WEBBOXES_BROKER_URL ?? '').trim() !== '' || (process.env.WEBBOXES_BOX_TOKEN ?? '').trim() !== ''
    if (inBox && this.root !== undefined && this.root !== this.home) files.push(join(this.root, 'SETUP-CODE.txt'))
    return files
  }

  private writePlainFiles(code: string): void {
    for (const file of this.setupPlainFiles()) {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, `${code}\n`, { mode: 0o600 })
    }
  }

  private clearPlainFiles(): void {
    for (const file of this.setupPlainFiles()) {
      if (existsSync(file)) rmSync(file, { force: true })
    }
  }

  private storedSetupHash(): string | undefined {
    const file = this.setupHashFile()
    if (file === undefined || !existsSync(file)) return undefined
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<SetupState>
      return typeof parsed.hash === 'string' && /^[0-9a-f]{64}$/.test(parsed.hash) ? parsed.hash : undefined
    } catch {
      return undefined
    }
  }

  private clearSetupFiles(): void {
    const hash = this.setupHashFile()
    if (hash !== undefined && existsSync(hash)) rmSync(hash, { force: true })
    this.clearPlainFiles()
  }

  /**
   * Generates the one-time first-run setup code on first boot while no account exists, keeps only its SHA-256 hash in the app home,
   * writes the code to SETUP-CODE.txt for the owner and prints it to the console (the box log). DENTAL_SETUP_CODE replaces it.
   */
  async initSetupCode(log: (line: string) => void = (line) => console.log(line)): Promise<void> {
    if (this.home === undefined) return
    if ((await this.userCount()) > 0) {
      this.clearSetupFiles()
      return
    }
    const hashFile = this.setupHashFile()!
    mkdirSync(this.home, { recursive: true })
    const envCode = (process.env.DENTAL_SETUP_CODE ?? '').trim()
    if (envCode !== '') {
      const state: SetupState = { hash: sha256(envCode), source: 'env', createdAt: new Date().toISOString() }
      writeFileSync(hashFile, `${JSON.stringify(state)}\n`, { mode: 0o600 })
      this.clearPlainFiles()
      log('dental-clinic: first-run setup code comes from DENTAL_SETUP_CODE; open /admin/einrichten and enter it.')
      return
    }
    const stored = this.storedSetupHash()
    let code = ''
    if (stored !== undefined) {
      for (const file of this.setupPlainFiles()) {
        if (!existsSync(file)) continue
        const candidate = readFileSync(file, 'utf8').trim()
        if (candidate !== '' && sha256(candidate) === stored) {
          code = candidate
          break
        }
      }
    }
    if (code === '') {
      code = randomBytes(16).toString('base64url')
      const state: SetupState = { hash: sha256(code), source: 'generated', createdAt: new Date().toISOString() }
      writeFileSync(hashFile, `${JSON.stringify(state)}\n`, { mode: 0o600 })
      this.setupAttempts = 0
      this.setupLockedUntil = 0
    }
    this.writePlainFiles(code)
    log(`dental-clinic: first-run setup code: ${code} (also in ${this.setupPlainFiles().join(' and ')}; single use at /admin/einrichten)`)
  }

  private wrongSetupCode(now: Date): SetupError {
    this.setupAttempts += 1
    if (this.setupAttempts >= SETUP_MAX_ATTEMPTS) {
      this.setupAttempts = 0
      this.setupLockedUntil = now.getTime() + SETUP_LOCK_MS
      return new SetupError('locked', `Zu viele falsche Einrichtungs-Codes. Bitte in ${String(Math.ceil(SETUP_LOCK_MS / 60_000))} Minuten erneut versuchen.`, Math.ceil(SETUP_LOCK_MS / 1000))
    }
    return new SetupError('wrong', 'Der Einrichtungs-Code fehlt oder ist falsch. Er steht in den Protokollen der Box (Konsole) und in der Datei SETUP-CODE.txt im App-Verzeichnis.')
  }

  /**
   * Creates the first admin account after checking the one-time setup code in constant time. The code is single use (removed on
   * success), repeated wrong tries lock the form for a while, and once any account exists setup refuses.
   */
  async completeSetup(input: { code?: unknown; email: unknown; password: unknown; name?: unknown }, now: Date = new Date()): Promise<User> {
    if (this.setupBusy) throw new SetupError('already', 'Die Einrichtung ist bereits abgeschlossen.')
    if ((await this.userCount()) > 0) throw new SetupError('already', 'Die Praxisverwaltung ist bereits eingerichtet. Bitte anmelden.')
    if (this.setupLockedUntil > now.getTime()) {
      const seconds = Math.ceil((this.setupLockedUntil - now.getTime()) / 1000)
      throw new SetupError('locked', `Zu viele falsche Einrichtungs-Codes. Bitte in ${String(Math.ceil(seconds / 60))} Minuten erneut versuchen.`, seconds)
    }
    if (this.setupLockedUntil !== 0) {
      this.setupLockedUntil = 0
      this.setupAttempts = 0
    }
    const stored = this.storedSetupHash()
    if (stored === undefined) {
      throw new SetupError('unavailable', 'Kein Einrichtungs-Code vorhanden. Bitte die App neu starten oder DENTAL_SETUP_CODE setzen.')
    }
    const code = typeof input.code === 'string' ? input.code.trim() : ''
    const expected = Buffer.from(stored, 'hex')
    const actual = createHash('sha256').update(code, 'utf8').digest()
    const valid = code !== '' && code.length <= 512 && actual.length === expected.length && timingSafeEqual(actual, expected)
    if (!valid) throw this.wrongSetupCode(now)
    this.setupBusy = true
    try {
      const user = await this.createUser({ email: input.email, password: input.password, name: input.name, role: 'admin' })
      this.clearSetupFiles()
      this.setupAttempts = 0
      this.setupLockedUntil = 0
      return user
    } finally {
      this.setupBusy = false
    }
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

  /**
   * Creates a single-use password reset token valid for 30 minutes and returns the plain token once. Only its SHA-256 hash is stored.
   * Unknown emails and addresses inside the resend cooldown return undefined (the login page shows the same neutral answer either way).
   */
  async requestPasswordReset(email: unknown, now: Date = new Date()): Promise<{ user: User; token: string } | undefined> {
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
    if (cleanEmail === '' || cleanEmail.length > 200) return undefined
    const row = await this.db.get<UserRow>('SELECT * FROM users WHERE email = ?', cleanEmail)
    if (row === undefined) return undefined
    const token = randomBytes(32).toString('base64url')
    const tokenHash = createHash('sha256').update(token, 'utf8').digest('hex')
    const nowIso = now.toISOString()
    const expiresAt = new Date(now.getTime() + PASSWORD_RESET_MINUTES * 60_000).toISOString()
    const cooldownStart = new Date(now.getTime() - PASSWORD_RESET_COOLDOWN_MS).toISOString()
    const created = await this.db.transaction(async (tx) => {
      const recent = await tx.get<{ token_hash: string }>('SELECT token_hash FROM password_resets WHERE user_id = ? AND created_at > ? LIMIT 1', row.id, cooldownStart)
      if (recent !== undefined) return false
      await tx.run('DELETE FROM password_resets WHERE user_id = ?', row.id)
      await tx.run('INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)', tokenHash, row.id, expiresAt, nowIso)
      return true
    })
    return created ? { user: toUser(row), token } : undefined
  }

  /** True while a reset token exists, is unused and not expired (used by the reset form before it accepts a new password). */
  async passwordResetIsValid(token: unknown, now: Date = new Date()): Promise<boolean> {
    const text = typeof token === 'string' ? token.trim() : ''
    if (text === '' || text.length > 200) return false
    const tokenHash = createHash('sha256').update(text, 'utf8').digest('hex')
    const row = await this.db.get<{ token_hash: string }>('SELECT token_hash FROM password_resets WHERE token_hash = ? AND expires_at > ?', tokenHash, now.toISOString())
    return row !== undefined
  }

  /**
   * Sets a new password from a reset token: single use (the row is deleted), expires after 30 minutes, and signs the account out everywhere.
   */
  async resetPassword(token: unknown, password: unknown, now: Date = new Date()): Promise<User> {
    const invalidLink = new AuthError('reset', 'Der Link zum Zurücksetzen ist ungültig oder abgelaufen. Bitte fordern Sie einen neuen Link an.')
    if (typeof password !== 'string' || password.length < 8) throw new AuthError('invalid', 'Das Passwort braucht mindestens 8 Zeichen.')
    if (password.length > 200) throw new AuthError('invalid', 'Das Passwort ist zu lang.')
    const text = typeof token === 'string' ? token.trim() : ''
    if (text === '' || text.length > 200) throw invalidLink
    const tokenHash = createHash('sha256').update(text, 'utf8').digest('hex')
    const passwordHash = await hashPassword(password)
    const nowIso = now.toISOString()
    return this.db.transaction(async (tx) => {
      const row = await tx.get<UserRow>(
        `SELECT users.* FROM password_resets JOIN users ON users.id = password_resets.user_id
         WHERE password_resets.token_hash = ? AND password_resets.expires_at > ?`,
        tokenHash,
        nowIso,
      )
      if (row === undefined) throw invalidLink
      await tx.run('UPDATE users SET password_hash = ? WHERE id = ?', passwordHash, row.id)
      await tx.run('DELETE FROM password_resets WHERE user_id = ?', row.id)
      await tx.run('DELETE FROM sessions WHERE user_id = ?', row.id)
      return toUser(row)
    })
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    auth: AuthService
  }
}

export const name = 'auth'
export const inject = ['db', 'appInstance']

export async function apply(ctx: Context): Promise<void> {
  const auth = new AuthService(ctx.db, ctx.appInstance.home, ctx.appInstance.root)
  await auth.initSetupCode()
  ctx.provide('auth', auth)
}
