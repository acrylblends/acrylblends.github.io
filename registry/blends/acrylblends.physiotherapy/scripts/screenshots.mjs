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
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'team@physio-muster.example'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'demo-praxis-2026'
const ADMIN_SETUP_CODE = process.env.SETUP_CODE ?? process.env.PHYSIO_SETUP_CODE ?? ADMIN_PASSWORD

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
    body: new URLSearchParams({ code: ADMIN_SETUP_CODE, name: 'Sabine Muster', email: ADMIN_EMAIL, password: ADMIN_PASSWORD, password2: ADMIN_PASSWORD }),
    redirect: 'manual',
  })
  if (setup.status !== 303) throw new Error(`could not create the admin account (${String(setup.status)})`)
  return (setup.headers.get('set-cookie') ?? '').split(';')[0] ?? ''
}

/** Requests a password reset for the admin account and reads the emailed link from the outbox SQLite file (PHYSIO_DB); returns the path with token. */
async function requestResetLink() {
  await fetch(`${BASE}/admin/passwort-vergessen`, {
    method: 'POST',
    headers: { origin: BASE, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email: ADMIN_EMAIL }),
    redirect: 'manual',
  })
  if (!process.env.PHYSIO_DB) return undefined
  const db = new DatabaseSync(process.env.PHYSIO_DB, { readOnly: true })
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

/** Posts the public booking form as multipart, optionally with a prescription PDF. */
async function submitBooking(fields, prescription) {
  const form = new FormData()
  for (const [key, value] of Object.entries(fields)) form.append(key, value)
  if (prescription !== undefined) form.append('prescription', new File([prescription.bytes], prescription.name, { type: prescription.type }))
  return fetch(`${BASE}/termin/buchen`, { method: 'POST', body: form, headers: { origin: BASE }, redirect: 'manual' })
}

function demoPrescriptionPdf() {
  const text = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'
  return new TextEncoder().encode(text)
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

  // A demo request with a prescription upload and its manage link, created through the public booking form.
  const demoDay = await findFreeDay('physio45', 'any', 2)
  const demoSlot = demoDay.slots.find((slot) => slot >= '09:00') ?? demoDay.slots[0]
  const bookingResponse = await submitBooking(
    {
      treatmentId: 'physio45',
      practitionerId: 'any',
      date: demoDay.date,
      start: demoSlot,
      locale: 'de',
      patientName: 'Sofia Berger',
      patientPhone: '+43 660 555 0198',
      patientEmail: 'sofia.berger@example.com',
      patientType: 'new',
      note: 'Bitte vormittags, falls möglich.',
      seriesSessions: '6',
      consent: 'on',
    },
    { name: 'verordnung-sofia.pdf', bytes: demoPrescriptionPdf(), type: 'application/pdf' },
  )
  if (bookingResponse.status !== 303) throw new Error(`demo booking failed: ${String(bookingResponse.status)} ${await bookingResponse.text()}`)
  const confirmationPath = bookingResponse.headers.get('location') ?? ''
  const referenceMatch = /bestaetigt\/([A-Z0-9-]+)/.exec(confirmationPath)
  const reference = referenceMatch?.[1] ?? ''
  const tokenMatch = /t=([A-Za-z0-9]+)/.exec(confirmationPath)
  const managePath = tokenMatch === null ? '' : `/termin/verwalten/${tokenMatch[1]}`
  const rescheduleDay = await findFreeDay('physio45', 'muster', 4)
  const manageQueryPath = `${managePath}?date=${rescheduleDay.date}&practitioner=muster`

  // A free day kept for the booking step screenshots (not held by the demo request).
  const displayDay = await findFreeDay('physio45', 'any', 6)
  const displaySlot = displayDay.slots.find((slot) => slot >= '09:00') ?? displayDay.slots[0]
  const homeVisitDay = await findFreeDay('hausbesuch', 'muster', 7)
  const homeVisitSlot = homeVisitDay.slots.find((slot) => slot >= '09:00') ?? homeVisitDay.slots[0]

  // Admin: a date with seeded appointments, a pending request, and the booking that carries the series.
  const { text: listHtml } = await fetchText('/admin/termine?view=list&status=all&q=' + encodeURIComponent(reference), adminCookie)
  const seriesBookingId = [...listHtml.matchAll(/\/admin\/termine\/([0-9a-f-]{36})/g)].map((match) => match[1])[0] ?? ''
  const { text: seededDetail } = seriesBookingId === '' ? { text: '' } : await fetchText(`/admin/termine/${seriesBookingId}`, adminCookie)
  const seededDate = parseDateLabelToIso(seededDetail, /\/admin\/termine\?view=day&amp;date=(\d{4}-\d{2}-\d{2})/) ?? parseDateLabelToIso(seededDetail, /view=day&date=(\d{4}-\d{2}-\d{2})/) ?? demoDay.date
  const { text: pendingList } = await fetchText('/admin/termine?view=list&status=requested', adminCookie)
  const pendingId = [...pendingList.matchAll(/\/admin\/termine\/([0-9a-f-]{36})/g)].map((match) => match[1])[0] ?? seriesBookingId

  // Home with the cookie banner (first visit), then without it.
  await browser.goto('/')
  await take('home-first-visit-1440.png', 'Home on a first visit: the hero, the practice promise and the cookie banner (essential storage only; external media is off until agreed)')
  await browser.setCookie('consent', 'v1-0')
  await browser.goto('/')
  await take('home-light-1440.png', 'Home in light mode on a desktop screen: the hero, the practice promise, treatments with 30, 45 and 60 minute sessions and the team')
  await browser.screenshot(join(OUT, 'screenshot.png'), { fullPage: false })

  await browser.colorScheme('dark')
  await browser.goto('/')
  await take('home-dark-1440.png', 'Home in dark mode (follows the system, or the toggle on the page)')

  // Public pages, light, full height.
  await browser.colorScheme('light')
  await browser.setCookie('consent', 'v1-0')
  for (const [file, path, caption] of [
    ['treatments-light-1440.png', '/leistungen', 'Treatments: sessions of 30, 45 or 60 minutes, prices, home visits and the acute pain card showing the phone number instead of a booking button'],
    ['treatment-detail-light-1440.png', '/leistungen/physio45', 'A treatment page: description, session length, cost and the booking button that preselects the treatment'],
    ['treatment-homevisit-light-1440.png', '/leistungen/hausbesuch', 'A home visit treatment: flagged as Hausbesuch, 60 minutes, with the booking button; the booking then asks for the service address'],
    ['team-light-1440.png', '/team', 'The team: Mag. Sabine Muster, Tobias Leitner, BSc and Nina Albrecht, BSc with their specialisations'],
    ['practice-light-1440.png', '/praxis', 'The practice: rooms, exercise area, equipment and accessibility'],
    ['new-patients-light-1440.png', '/neu-patienten', 'New patients: the first visit in three steps and what to bring, including the prescription'],
    ['insurance-light-1440.png', '/versicherung', 'Prescription and costs: treatment on prescription (all public insurers), private therapy and private insurance'],
    ['faq-light-1440.png', '/faq', 'Frequently asked questions, including home visits, series and the no-show rule, also published as FAQ structured data'],
    ['contact-light-1440.png', '/kontakt', 'Contact and directions: address, opening hours, click-to-call, transit and the map (loads OpenStreetMap only after consent)'],
    ['imprint-light-1440.png', '/impressum', 'Imprint with the ECG and MedienG fields, filled from the practice settings'],
    ['privacy-light-1440.png', '/datenschutz', 'Privacy policy (DSGVO), including booking data and the private prescription upload'],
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
  await take('booking-step1-light-1440.png', 'Booking, step 1: choose a treatment with its session length (30, 45 or 60 minutes); the acute pain notice sits below the choices')
  await browser.goto(`/termin?treatment=physio45&practitioner=any&date=${displayDay.date}`)
  await take('booking-step2-light-1440.png', 'Booking, step 2: therapist or "any", the date, and the free slots worked out from schedules, breaks and blocks')
  await browser.goto(`/termin/daten?treatment=physio45&practitioner=any&date=${displayDay.date}&start=${displaySlot}`)
  await take('booking-step3-light-1440.png', 'Booking, step 3: details, the optional prescription upload (PDF, JPEG or PNG, max. 5 MB) or series code, and the no-show rule text', { fullPage: true })
  await browser.goto(`/termin/daten?treatment=hausbesuch&practitioner=muster&date=${homeVisitDay.date}&start=${homeVisitSlot}`)
  await take('booking-homevisit-light-1440.png', 'Booking a home visit: the service address (street, postcode, city) is asked for and stored on the booking', { fullPage: true })
  await browser.goto(confirmationPath)
  await take('booking-confirmation-light-1440.png', 'The confirmation page: reference, details, the series code with the remaining sessions, the manage link and the calendar file download')
  await browser.goto(managePath)
  await take('booking-manage-light-1440.png', 'The manage page from the email: cancel or move the appointment, with the series code, remaining sessions and the no-show rule')
  await browser.goto(manageQueryPath)
  await take('booking-reschedule-light-1440.png', 'Moving an appointment: available times for the chosen day')

  // Booking and home on a phone, light and dark.
  await browser.viewport(390, 844, true)
  await browser.goto('/')
  await take('home-light-390.png', 'Home on a phone (390 px): mobile first, the menu collapses behind the menu button')
  await browser.colorScheme('dark')
  await browser.goto('/')
  await take('home-dark-390.png', 'Home on a phone in dark mode')
  await browser.colorScheme('light')
  await browser.goto(`/termin?treatment=physio45&practitioner=any&date=${displayDay.date}`)
  await take('booking-step2-light-390.png', 'Booking, step 2 on a phone')
  await browser.goto(`/termin/daten?treatment=physio45&practitioner=any&date=${displayDay.date}&start=${displaySlot}`)
  await take('booking-step3-light-390.png', 'Booking, step 3 on a phone: prescription upload, series code and the no-show rule', { fullPage: true })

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
    console.log('skip admin-reset-light-1440.png: start the app with PHYSIO_DB set to its SQLite file so the script can read the emailed link from the outbox')
  } else {
    await browser.goto(resetPath)
    await take('admin-reset-light-1440.png', 'The reset link opens the form for a new password; the link works once and expires after 30 minutes')
  }

  await browser.setCookie('sid', adminSid)
  await browser.goto('/admin')
  await take('admin-dashboard-light-1440.png', 'Practice admin dashboard: today, open requests, confirmed appointments in the next seven days and the mail status', { fullPage: true })
  await browser.goto(`/admin/termine?view=day&date=${demoDay.date}`)
  await take('admin-bookings-day-light-1440.png', 'Admin bookings, day view: therapist columns with the time-positioned appointments, breaks and blocks')
  await browser.goto(`/admin/termine?view=week&date=${demoDay.date}`)
  await take('admin-bookings-week-light-1440.png', 'Admin bookings, week view with every day of the week')
  await browser.goto('/admin/termine?view=list')
  await take('admin-bookings-list-light-1440.png', 'Admin bookings, list view with status, therapist and search filters')
  await browser.goto(`/admin/termine/${seriesBookingId === '' ? pendingId : seriesBookingId}`)
  await take('admin-booking-detail-light-1440.png', 'A booking on a prescription: details, the series code with sessions left, the private prescription link, history and the actions accept, move, cancel, complete and no-show', { fullPage: true })
  await browser.goto('/admin/serien')
  await take('admin-series-light-1440.png', 'Series and prescriptions: each series with total, counted and remaining sessions, and the admin-only prescription download', { fullPage: true })
  await browser.goto('/admin/termine/neu')
  await take('admin-new-booking-light-1440.png', 'A new booking entered by the practice: confirmed at once, with home-visit address, prescription upload and series code', { fullPage: true })
  await browser.goto('/admin/zeiten')
  await take('admin-hours-light-1440.png', 'Opening hours, closures and holidays, blocked times, and links to each therapist\'s working hours', { fullPage: true })
  await browser.goto('/admin/zeiten/mitarbeiter/muster')
  await take('admin-staff-schedule-light-1440.png', 'One therapist\'s working hours and breaks (Europe/Vienna wall clock)', { fullPage: true })
  await browser.goto('/admin/leistungen')
  await take('admin-treatments-light-1440.png', 'Treatments admin: every treatment with session length, cost note, home visit, online booking and order, and the editor behind each one', { fullPage: true })
  await browser.goto('/admin/einstellungen/behandler/muster')
  await take('admin-practitioners-light-1440.png', 'A therapist profile: name, role, specialisations and biography in German and English, allowed treatments, order, active switch and the link to working hours', { fullPage: true })
  await browser.goto('/admin/einstellungen/behandler/neu')
  await take('admin-practitioner-new-light-1440.png', 'Adding a fourth therapist profile: the form creates the profile, then working hours are set under Zeiten & Sperren', { fullPage: true })
  await browser.goto('/admin/inhalte')
  await take('admin-content-light-1440.png', 'Content admin: every page and text grouped, the hero video source (YouTube link, uploaded file or none), start second and loop', { fullPage: true })
  await browser.goto('/admin/inhalte?gruppe=startseite')
  await take('admin-content-editor-light-1440.png', 'The text editor: German and English side by side for every text of a page; saving publishes at once', { fullPage: true })
  await browser.goto('/admin/vorschlaege')
  await take('admin-proposals-light-1440.png', 'Agent proposals: each change waits here with its old and new text until a team member approves or rejects it')
  await browser.goto('/admin/einstellungen')
  await take('admin-settings-light-1440.png', 'Settings: practice and legal facts, therapist profiles, booking rules, and team accounts', { fullPage: true })

  // Admin on a phone and in dark mode.
  await browser.viewport(390, 844, true)
  await browser.goto('/admin')
  await take('admin-dashboard-light-390.png', 'Admin dashboard on a phone')
  await browser.goto(`/admin/termine?view=day&date=${demoDay.date}`)
  await take('admin-bookings-day-light-390.png', 'Admin bookings day view on a phone (the columns scroll sideways)')

  await browser.viewport(1440, 900, false)
  await browser.colorScheme('dark')
  await browser.goto(`/admin/termine?view=day&date=${demoDay.date}`)
  await take('admin-bookings-day-dark-1440.png', 'Admin bookings day view in dark mode')
  await browser.goto('/admin/serien')
  await take('admin-series-dark-1440.png', 'Series and prescriptions in dark mode', { fullPage: true })
} finally {
  await browser.close()
}

writeFileSync(join(OUT, 'screenshots.json'), `${JSON.stringify({ screens }, null, 2)}\n`)
console.log(`wrote ${String(screens.length)} screens to ${OUT}`)
