#!/usr/bin/env node
// Takes the gallery screenshots (docs/*.png and docs/screenshots.json) from a running app, through headless Chrome and the DevTools protocol.
// Never a capture of the real screen. Usage: BASE_URL=http://127.0.0.1:3345 node scripts/screenshots.mjs
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as sleep } from 'node:timers/promises'

const BASE = (process.env.BASE_URL ?? 'http://127.0.0.1:3345').replace(/\/+$/, '')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = process.env.OUT_DIR ?? join(ROOT, 'docs')
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const CHROME_DIR = process.env.CHROME_DIR ?? join(ROOT, '.acrylblends', 'screenshots-chrome')
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'team@praxis-muster.example'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'demo-praxis-2026'
const ADMIN_SETUP_CODE = process.env.SETUP_CODE ?? process.env.DENTAL_SETUP_CODE ?? ADMIN_PASSWORD

mkdirSync(OUT, { recursive: true })

// ---------- CDP ----------
async function launchChrome(port = 9377) {
  mkdirSync(CHROME_DIR, { recursive: true })
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    `--remote-debugging-port=${port}`, `--user-data-dir=${CHROME_DIR}`, '--window-size=1440,900', 'about:blank',
  ], { stdio: 'ignore' })
  let wsUrl
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`)
      const targets = await res.json()
      const page = targets.find((target) => target.type === 'page')
      if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break }
    } catch {}
    await sleep(150)
  }
  if (!wsUrl) { chrome.kill('SIGKILL'); throw new Error('Chrome CDP did not start') }
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
  let seq = 0
  const waiters = new Map()
  const events = new Map()
  ws.onmessage = (message) => {
    const data = JSON.parse(message.data)
    if (data.id !== undefined) {
      const waiter = waiters.get(data.id)
      if (waiter) { waiters.delete(data.id); if (data.error) waiter.reject(new Error(JSON.stringify(data.error))); else waiter.resolve(data.result) }
    } else if (data.method) {
      const list = events.get(data.method)
      if (list) { events.set(data.method, []); for (const fn of list) fn(data.params) }
    }
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq
    waiters.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
  })
  const once = (method) => new Promise((resolve) => {
    const list = events.get(method) ?? []
    list.push(resolve)
    events.set(method, list)
  })
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  return {
    send,
    async viewport(width, height, mobile = false) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
    },
    async colorScheme(scheme) {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] })
    },
    async setCookie(name, value) {
      await send('Network.setCookie', { name, value, url: `${BASE}/`, path: '/' })
    },
    async clearCookies() {
      await send('Network.clearBrowserCookies')
    },
    async goto(path, waitMs = 350) {
      const loaded = once('Page.loadEventFired')
      await send('Page.navigate', { url: path.startsWith('http') ? path : `${BASE}${path}` })
      await Promise.race([loaded, sleep(6000)])
      await sleep(waitMs)
    },
    async screenshot(path, { fullPage = false, format = 'png', quality } = {}) {
      let params = { format, ...(quality ? { quality } : {}) }
      if (fullPage) {
        const metrics = await send('Page.getLayoutMetrics')
        const size = metrics.cssContentSize ?? metrics.contentSize
        params = { ...params, captureBeyondViewport: true, clip: { x: 0, y: 0, width: size.width, height: Math.ceil(size.height), scale: 1 } }
      }
      const shot = await send('Page.captureScreenshot', params)
      writeFileSync(path, Buffer.from(shot.data, 'base64'))
      return path
    },
    async close() {
      try { await send('Browser.close') } catch {}
      try { ws.close() } catch {}
      chrome.kill('SIGTERM')
      await sleep(200)
    },
  }
}

// ---------- HTTP helpers ----------
async function fetchText(path, cookie) {
  const res = await fetch(`${BASE}${path}`, { headers: cookie ? { cookie } : {}, redirect: 'manual' })
  return { res, text: await res.text() }
}

async function loginOrSetup() {
  const attempt = await fetch(`${BASE}/admin/anmeldung`, {
    method: 'POST',
    headers: { origin: BASE, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    redirect: 'manual',
  })
  if (attempt.status === 303) return (attempt.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
  const setup = await fetch(`${BASE}/admin/einrichten`, {
    method: 'POST',
    headers: { origin: BASE, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: ADMIN_SETUP_CODE, name: 'Dr. Muster', email: ADMIN_EMAIL, password: ADMIN_PASSWORD, password2: ADMIN_PASSWORD }),
    redirect: 'manual',
  })
  if (setup.status !== 303) throw new Error(`could not create the admin account (${String(setup.status)})`)
  return (setup.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
}

/** Requests a password reset for the admin account and reads the emailed link from the outbox SQLite file (DENTAL_DB); returns the path with token. */
async function requestResetLink() {
  await fetch(`${BASE}/admin/passwort-vergessen`, {
    method: 'POST',
    headers: { origin: BASE, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email: ADMIN_EMAIL }),
    redirect: 'manual',
  })
  if (!process.env.DENTAL_DB) return undefined
  const db = new DatabaseSync(process.env.DENTAL_DB, { readOnly: true })
  try {
    const row = db.prepare("SELECT text FROM mail_outbox WHERE kind = 'password_reset' ORDER BY id DESC LIMIT 1").get()
    const match = row === undefined ? null : /(https?:\/\/[^\s]+\/admin\/passwort-neu\?token=[A-Za-z0-9_-]+)/.exec(String(row.text))
    if (match === null) return undefined
    const url = new URL(match[1])
    return `${url.pathname}${url.search}`
  } finally {
    db.close()
  }
}

/** Finds the first free date for a treatment that has slots, from the booking page HTML, and the slots of that day. */
async function findFreeDay(treatment, practitioner, startOffset = 1) {
  const today = new Date()
  for (let offset = startOffset; offset < startOffset + 40; offset += 1) {
    const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offset))
    const date = day.toISOString().slice(0, 10)
    const { text } = await fetchText(`/termin?treatment=${encodeURIComponent(treatment)}&practitioner=${encodeURIComponent(practitioner)}&date=${date}`)
    const slots = [...text.matchAll(/name="start" value="(\d{2}:\d{2})"/g)].map((match) => match[1])
    if (slots.length > 0) return { date, slots }
  }
  throw new Error(`no free day found for ${treatment}`)
}

function parseDateLabelToIso(text, pattern) {
  const match = pattern.exec(text)
  return match?.[1]
}

// ---------- run ----------
const browser = await launchChrome(Number(process.env.CDP_PORT ?? 9377))
const screens = []
const take = async (file, label, options = {}) => {
  await browser.screenshot(join(OUT, file), options)
  screens.push({ file, caption: label })
  console.log('shot', file)
}

try {
  await browser.viewport(1440, 900, false)
  await browser.colorScheme('light')
  await browser.clearCookies()

  // First-run setup page, before any admin account exists.
  await browser.goto('/admin/einrichten')
  await take('admin-setup-light-1440.png', 'First-run setup: the one-time setup code is read from the box files or logs; the first admin account is created here', { fullPage: true })

  const adminCookie = await loginOrSetup()
  const adminSid = adminCookie.replace(/^sid=/, '')

  // A demo request and its manage link, created through the public booking form.
  const freeDay = await findFreeDay('prophylaxe', 'any', 2)
  const freeSlot = freeDay.slots.find((slot) => slot >= '09:00') ?? freeDay.slots[0]
  const bookingResponse = await fetch(`${BASE}/termin/buchen`, {
    method: 'POST',
    headers: { origin: BASE, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      treatmentId: 'prophylaxe',
      practitionerId: 'any',
      date: freeDay.date,
      start: freeSlot,
      locale: 'de',
      patientName: 'Clara Berger',
      patientPhone: '+43 660 555 0199',
      patientEmail: 'clara.berger@example.com',
      patientType: 'new',
      note: 'Bitte am Nachmittag, falls möglich.',
      consent: 'on',
    }),
    redirect: 'manual',
  })
  if (bookingResponse.status !== 303) throw new Error(`demo booking failed: ${String(bookingResponse.status)}`)
  const confirmationPath = bookingResponse.headers.get('location') ?? ''
  const tokenMatch = /t=([A-Za-z0-9]+)/.exec(confirmationPath)
  const managePath = tokenMatch === null ? '' : `/termin/verwalten/${tokenMatch[1]}`
  const rescheduleDay = await findFreeDay('prophylaxe', 'muster', 4)
  const manageQueryPath = `${managePath}?date=${rescheduleDay.date}&practitioner=muster`

  // Admin: a date with seeded appointments and a pending request.
  const { text: listHtml } = await fetchText('/admin/termine?view=list&status=all', adminCookie)
  const detailIds = [...listHtml.matchAll(/\/admin\/termine\/([0-9a-f-]{36})/g)].map((match) => match[1])
  const seededId = detailIds.find((id) => !/^$/.test(id)) ?? ''
  const { text: seededDetail } = seededId === '' ? { text: '' } : await fetchText(`/admin/termine/${seededId}`, adminCookie)
  const seededDate = parseDateLabelToIso(seededDetail, /\/admin\/termine\?view=day&amp;date=(\d{4}-\d{2}-\d{2})/) ?? parseDateLabelToIso(seededDetail, /view=day&date=(\d{4}-\d{2}-\d{2})/) ?? freeDay.date
  const { text: pendingList } = await fetchText('/admin/termine?view=list&status=requested', adminCookie)
  const pendingId = [...pendingList.matchAll(/\/admin\/termine\/([0-9a-f-]{36})/g)].map((match) => match[1])[0] ?? seededId

  // Home with the cookie banner (first visit), then without it.
  await browser.goto('/')
  await take('home-first-visit-1440.png', 'Home on a first visit: the hero, the practice promise and the cookie banner (essential storage only; external media is off until agreed)')
  await browser.setCookie('consent', 'v1-0')
  await browser.goto('/')
  await take('home-light-1440.png', 'Home in light mode on a desktop screen: hero with the editable video space, the promise, treatments and team')
  await browser.screenshot(join(OUT, 'screenshot.png'), { fullPage: false })

  await browser.colorScheme('dark')
  await browser.goto('/')
  await take('home-dark-1440.png', 'Home in dark mode (follows the system, or the toggle on the page)')

  // External media consent: the YouTube hero plays as a muted background video.
  await browser.colorScheme('light')
  await browser.setCookie('consent', 'v1-1')
  await browser.goto('/', 1800)
  await take('home-video-1440.png', 'Home after agreeing to external media: the YouTube link set in the admin plays as a muted, looping background video in the hero')

  // Public pages, light, full height.
  await browser.setCookie('consent', 'v1-0')
  for (const [file, path, caption] of [
    ['treatments-light-1440.png', '/leistungen', 'Treatments: every service with its duration and cost note, the emergency card showing the phone number instead of a booking button'],
    ['treatment-detail-light-1440.png', '/leistungen/prophylaxe', 'A treatment page: description, duration, cost and the booking button that preselects the treatment'],
    ['team-light-1440.png', '/team', 'The team: Dr. Muster, Dr. Berger and Andrea Huber, BSc with their focus areas'],
    ['practice-light-1440.png', '/praxis', 'The practice: rooms, equipment and accessibility'],
    ['new-patients-light-1440.png', '/neu-patienten', 'New patients: the first visit in three steps and what to bring'],
    ['insurance-light-1440.png', '/versicherung', 'Insurance: all public insurers, Wahlarzt and private insurance'],
    ['faq-light-1440.png', '/faq', 'Frequently asked questions, also published as FAQ structured data'],
    ['contact-light-1440.png', '/kontakt', 'Contact and directions: address, opening hours, click-to-call, transit and the map (loads OpenStreetMap only after consent)'],
    ['imprint-light-1440.png', '/impressum', 'Imprint with the ECG and MedienG fields, filled from the practice settings'],
    ['privacy-light-1440.png', '/datenschutz', 'Privacy policy (DSGVO), including the booking data'],
    ['cookie-settings-light-1440.png', '/cookie-einstellungen', 'Cookie settings: essential storage always on, external media off by default'],
  ]) {
    await browser.goto(path)
    await take(file, caption, { fullPage: true })
  }

  // English home.
  await browser.goto('/en')
  await take('home-en-light-1440.png', 'The English home page under /en (German is the root, English the second language)')

  // Contact in dark with the map after external media consent.
  await browser.colorScheme('dark')
  await browser.setCookie('consent', 'v1-1')
  await browser.goto('/kontakt')
  await take('contact-map-dark-1440.png', 'Contact in dark mode after external media consent: the OpenStreetMap map and the link to plan a route')
  await browser.setCookie('consent', 'v1-0')

  // Booking flow.
  await browser.colorScheme('light')
  await browser.viewport(1440, 900, false)
  await browser.goto('/termin')
  await take('booking-step1-light-1440.png', 'Booking, step 1: choose a treatment (each with its own duration); the emergency notice sits below the choices')
  await browser.goto(`/termin?treatment=prophylaxe&practitioner=any&date=${freeDay.date}`)
  await take('booking-step2-light-1440.png', 'Booking, step 2: practitioner or "any", the date, and the free slots worked out from schedules, breaks and blocks')
  await browser.goto(`/termin/daten?treatment=prophylaxe&practitioner=any&date=${freeDay.date}&start=${freeSlot}`)
  await take('booking-step3-light-1440.png', 'Booking, step 3: name, phone, email, new or returning patient, an optional note and the GDPR consent checkbox, with no health data asked')
  await browser.goto(confirmationPath)
  await take('booking-confirmation-light-1440.png', 'The confirmation page: reference, details, the manage link and the calendar file download')
  await browser.goto(managePath)
  await take('booking-manage-light-1440.png', 'The manage page from the email: cancel or move the appointment to another free time')
  await browser.goto(manageQueryPath)
  await take('booking-reschedule-light-1440.png', 'Moving an appointment: available times for the chosen day')

  // Booking on a phone.
  await browser.viewport(390, 844, true)
  await browser.goto('/')
  await take('home-light-390.png', 'Home on a phone (390 px): mobile first, the menu collapses behind the menu button')
  await browser.goto(`/termin?treatment=prophylaxe&practitioner=any&date=${freeDay.date}`)
  await take('booking-step2-light-390.png', 'Booking, step 2 on a phone')
  await browser.goto(`/termin/daten?treatment=prophylaxe&practitioner=any&date=${freeDay.date}&start=${freeSlot}`)
  await take('booking-step3-light-390.png', 'Booking, step 3 on a phone')

  // Admin.
  await browser.viewport(1440, 900, false)
  await browser.clearCookies()
  await browser.colorScheme('light')
  await browser.goto('/admin/anmeldung')
  await take('admin-login-light-1440.png', 'Practice admin sign-in; the first visit creates the first admin account at /admin/einrichten; "Passwort vergessen?" starts an emailed reset')
  await browser.goto('/admin/passwort-vergessen')
  await take('admin-forgot-light-1440.png', 'Password reset: the team member enters their email address and gets a single-use link valid for 30 minutes (the answer is the same for unknown addresses)')
  const resetPath = await requestResetLink()
  if (resetPath === undefined) {
    console.log('skip admin-reset-light-1440.png: start the app with DENTAL_DB set to its SQLite file so the script can read the emailed link from the outbox')
  } else {
    await browser.goto(resetPath)
    await take('admin-reset-light-1440.png', 'The reset link opens the form for a new password; the link works once and expires after 30 minutes')
  }

  await browser.setCookie('sid', adminSid)
  await browser.goto('/admin')
  await take('admin-dashboard-light-1440.png', 'Practice admin dashboard: today, open requests, confirmed appointments in the next seven days and the mail status', { fullPage: true })
  await browser.goto(`/admin/termine?view=day&date=${seededDate}`)
  await take('admin-bookings-day-light-1440.png', 'Admin bookings, day view: practitioner columns with the time-positioned appointments, breaks and blocks')
  await browser.goto(`/admin/termine?view=week&date=${seededDate}`)
  await take('admin-bookings-week-light-1440.png', 'Admin bookings, week view with every day of the week')
  await browser.goto('/admin/termine?view=list')
  await take('admin-bookings-list-light-1440.png', 'Admin bookings, list view with status, practitioner and search filters')
  await browser.goto(`/admin/termine/${pendingId}`)
  await take('admin-booking-detail-light-1440.png', 'An open request: details, history, and the actions accept, move, cancel, complete and no-show', { fullPage: true })
  await browser.goto('/admin/termine/neu')
  await take('admin-new-booking-light-1440.png', 'A new booking entered by the practice: confirmed at once and emailed to the patient', { fullPage: true })
  await browser.goto('/admin/zeiten')
  await take('admin-hours-light-1440.png', 'Opening hours, closures and holidays, blocked times, and links to each practitioner\'s working hours', { fullPage: true })
  await browser.goto('/admin/zeiten/mitarbeiter/muster')
  await take('admin-staff-schedule-light-1440.png', 'One practitioner\'s working hours and breaks (Europe/Vienna wall clock)', { fullPage: true })
  await browser.goto('/admin/leistungen')
  await take('admin-treatments-light-1440.png', 'Treatments admin: every treatment with duration, cost note, online booking and order, and the editor behind each one', { fullPage: true })
  await browser.goto('/admin/einstellungen/behandler/muster')
  await take('admin-practitioners-light-1440.png', 'A practitioner profile: name, role and biography in German and English, allowed treatments, order, active switch and the link to working hours', { fullPage: true })
  await browser.goto('/admin/einstellungen/behandler/neu')
  await take('admin-practitioner-new-light-1440.png', 'Adding a fourth practitioner profile: the form creates the profile, then working hours are set under Zeiten & Sperren', { fullPage: true })
  await browser.goto('/admin/inhalte')
  await take('admin-content-light-1440.png', 'Content admin: every page and text grouped, the hero video source (YouTube link, uploaded file or none), start second and loop', { fullPage: true })
  await browser.goto('/admin/inhalte?gruppe=startseite')
  await take('admin-content-editor-light-1440.png', 'The text editor: German and English side by side for every text of a page; saving publishes at once', { fullPage: true })
  await browser.goto('/admin/vorschlaege')
  await take('admin-proposals-light-1440.png', 'Agent proposals: each change waits here with its old and new text until a team member approves or rejects it')
  await browser.goto('/admin/einstellungen')
  await take('admin-settings-light-1440.png', 'Settings: practice and legal facts, practitioner profiles, booking rules, and team accounts', { fullPage: true })

  // Admin on a phone and in dark mode.
  await browser.viewport(390, 844, true)
  await browser.goto('/admin')
  await take('admin-dashboard-light-390.png', 'Admin dashboard on a phone')
  await browser.goto(`/admin/termine?view=day&date=${seededDate}`)
  await take('admin-bookings-day-light-390.png', 'Admin bookings day view on a phone (the columns scroll sideways)')

  await browser.viewport(1440, 900, false)
  await browser.colorScheme('dark')
  await browser.goto(`/admin/termine?view=day&date=${seededDate}`)
  await take('admin-bookings-day-dark-1440.png', 'Admin bookings day view in dark mode')
} finally {
  await browser.close()
}

writeFileSync(join(OUT, 'screenshots.json'), `${JSON.stringify({ screens }, null, 2)}\n`)
console.log(`wrote ${String(screens.length)} screens to ${OUT}`)
