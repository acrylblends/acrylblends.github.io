# Dental Clinic Blend - design plan

Status: plan for review, no code yet. 2026-12-18.

## Product

One ACRYL Blend for a dental practice: a public website (German first, English second), online booking, and a practice admin behind sign-in for the team. Demo content is the fictional practice "Zahnarztpraxis Dr. Muster, Wien" with invented people, address, phone and prices; no real patient data. The Blend is the template for a real dental practice and any other practice: facts, texts and media are changed in the admin, not in code.

Built with the current framework: create-blends 1.7.55 (1.7.54 until 1.7.55 is published), newest Blend conventions: every feature is a Cordis plugin folder `plugins/<name>/` with a row in `blend.yaml`; `src/` only composes the app; data on the `db` port (library plugins `db` + `db-sqlite`, added with `npx @acryldev/blends add db-sqlite`). Runs standalone (`npm start`), in the ACRYL frame (`npm run dev`), and as a WebBoxes.ai box.

## Reused from 23-clinic-booking

- Domain vocabulary and shapes: Practitioner, Patient, Appointment/Booking, treatment type, status; `ClinicError`-style typed domain errors mapped to HTTP 400/404/409.
- Time, date and validation rules from `plugins/clinic/domain.ts`: HH:MM minute helpers, date labels, cleaning/validating names, dates, times, durations, day metrics.
- Store port pattern (`Store<S>`, `memoryStore`, `jsonFileStore`): kept for the port shape and in-memory fakes; production moves to SQLite through `db-sqlite` so booking writes are transactions and survive restarts.
- Service-as-plugin pattern (`plugins/clinic/index.ts`: `name`/`inject`/`apply`, `ctx.provide`, `declare module '@deepseek-ai/cordis'`): becomes `practice`, `content`, `booking`, `mail`, `auth`.
- UI patterns from `clinic-shell/core.ts`, `schedule`, `appointments`, `directory`, `admin`: shell helper (escapeHtml, prefix-aware href, notice, page), practitioner-column day schedule with time-positioned appointment blocks and a detail panel with actions, appointment create/reschedule/status forms, settings and list pages.
- Seed-data approach (`seed.ts`, deterministic demo data).
- Test approach: `node:test`, boot the whole app in process, `router.request()` for routes, tests pass under different `TZ` values; no port or credentials needed.
- Not carried over: rooms as a booking resource (one treatment room per practitioner), the generic reports screen, and the old vendored framework plugin copies (the new project uses the 1.7.55 template and library plugins from npm).

## Screens and addresses

German at the root; English under `/en`.

### Public website

- `/` Home: hero with editable background video (YouTube link or uploaded file, poster, headline, subline, CTAs), the practice's promise, treatments grid, team preview, opening hours + emergency box, contact/route preview, FAQ preview, footer.
- `/leistungen` and `/leistungen/<slug>`: treatments and services (check-ups, hygiene, fillings, root canal, implants, aesthetic, children, anxiety patients, emergencies); duration, description, price note (text), "Termin buchen" button preselecting the treatment. The emergency page shows the phone number instead of the booking form.
- `/team`, `/praxis` (practice, rooms, equipment), `/neu-patienten`, `/versicherung` (Kassen, Wahlarzt, private), `/faq`, `/kontakt` (address, phone click-to-call, email, hours, map click-to-load, directions by public transport / car / parking).
- `/impressum` (ECG + MedienG fields), `/datenschutz` (DSGVO including booking data), cookie banner (non-essential off by default, external media opt-in), `/sitemap.xml`, `/robots.txt`, 404 page.
- Light and dark theme (prefers-color-scheme plus a manual toggle), system font stack, no third-party request before consent.

### Online booking (patient)

- `/termin`: step 1 treatment, step 2 practitioner ("any" or a named one), day picker and free slots, step 3 details (name, phone, email, new or returning patient, optional short note, GDPR consent checkbox; no medical history fields), step 4 review and submit. Emergency treatment shows the phone number block instead of the form.
- `/termin/bestaetigt/<reference>`: confirmation page, also linked from the email.
- `/termin/verwalten/<token>`: cancel and reschedule pages from the email; reschedule re-runs availability and moves the booking.

### Practice admin (German, behind sign-in)

- `/admin/anmeldung`: sign-in; `/admin/einrichten` first-run setup creates the first admin account only while no account exists; `/admin/abmelden`.
- `/admin` dashboard: today's bookings, pending requests, quick links, mail-outbox warning when mail is not configured.
- `/admin/termine`: bookings list and day/week schedule (clinic-booking daybook adapted: practitioner columns, time-positioned blocks, date navigation, filters, detail panel); actions accept, cancel (patient email), move (date/time/practitioner/treatment), complete, no-show; new booking by staff.
- `/admin/zeiten`: opening hours per weekday (blocks), closures/holidays (date ranges and name), staff schedules per weekday with breaks, blocked times (single or range, per practitioner or whole practice).
- `/admin/leistungen`: treatments and durations (DE/EN name and description, duration, price text, bookable online on/off, order, active).
- `/admin/inhalte`: edit every page and text in DE and EN (grouped by page, section, field); media library (hero video: YouTube link / uploaded file / none, poster, start seconds; images and alt texts); draft and "publish now"; a publish goes live at once.
- `/admin/vorschlaege`: agent proposals with diff, approve (publishes) or reject.
- `/admin/einstellungen`: practice facts (name, address, phone, email, emergency phone, UID, legal fields), booking settings (lead time, max days ahead, slot step, auto-accept), SEO defaults, team accounts and roles, outbox log.

## Plugins (one feature each, with a row in blend.yaml)

| Plugin | Owns | Uses |
| --- | --- | --- |
| `db`, `db-sqlite` (library) | SQLite file in the app home, numbered migrations in `migrations/` | instance |
| `practice` | Service `ctx.practice`: settings, opening hours, closures, practitioners, schedules/breaks, blocks, treatments; validation; Vienna time helpers; DB access for these tables | db |
| `content` | Service `ctx.content`: bilingual content keys/pages/sections with draft and published versions, media records, publish; read by website, legal, booking flow, agent tools, admin | db |
| `booking` | Service `ctx.booking`: availability engine (pure `domain.ts`), slots for date/treatment/practitioner-any, lifecycle (request, accept, cancel, move, complete, no-show), manage tokens, conflict-safe transaction, booking events; no HTTP | db, practice |
| `mail` | Service `ctx.mail`: DE/EN templates (request received, confirmed, moved, cancelled, reminder), ICS calendar attachment (Europe/Vienna, confirmed/update sequence), manage links; providers: outbox (default, stored and shown in admin), Resend HTTP, SMTP via env | content, practice |
| `reminders` | Cordis effect timer plus boot catch-up; sends the day-before reminder for confirmed bookings the next Vienna day, once per booking and date | booking, mail |
| `auth` | Staff accounts (scrypt from node:crypto), sessions in DB with httpOnly SameSite=Lax cookie, CSRF on admin forms, first-run setup, roles admin/staff | db |
| `website` | Public pages in DE/EN (server-rendered JSX from content/practice/booking), layout (header, nav, footer, language switch, theme toggle), hero video renderer, SEO (localized title/description, canonical, hreflang, OpenGraph, JSON-LD Dentist + FAQPage, sitemap.xml, robots.txt), 404; escapes all text | content, practice, booking, legal |
| `legal` | Impressum (ECG/MedienG) and DSGVO privacy pages from settings and content; cookie banner (essential only by default, external media off by default); blocks YouTube and the map until external-media consent | content, practice |
| `book-online` | Patient booking flow, confirmation, manage/cancel/reschedule routes; validation, consent checkbox, emergency phone path | booking, practice, content, mail |
| `admin` | Admin shell/nav, dashboard, sign-in/out/first-run routes, shared admin helpers | auth, practice, booking, content |
| `admin-bookings` | `/admin/termine`: day/week schedule and list, detail panel, accept/cancel/move/complete/no-show/new | admin, booking, mail |
| `admin-schedule` | `/admin/zeiten`: opening hours, closures, staff schedules/breaks, blocks | admin, practice |
| `admin-treatments` | `/admin/leistungen`: treatments and durations | admin, practice, content |
| `admin-content` | `/admin/inhalte`: content editor DE/EN, media and hero video settings, drafts and publish; `/admin/vorschlaege`: proposal approval | admin, content, practice |
| `admin-settings` | `/admin/einstellungen`: practice/legal/booking/SEO settings, team accounts, outbox log | admin, practice, auth, mail |
| `agent-tools` | DSH tools via `ctx.tools.register(defineTool(...))` inside `ctx.effect` (the agent template pattern; stays PENDING without a `tools` service): read overview/content/settings, propose content or settings changes, list proposals; never publishes directly or touches patient data | content, practice |

## Data model (SQLite migrations)

- `practice_settings` (key, value JSON); `practitioners`; `treatments` (slug, duration_min, bookable_online, active, sort, price text, names/descriptions DE/EN); `opening_hours` (weekday, start_min, end_min); `practitioner_schedules` (practitioner, weekday, start_min, end_min); `breaks` (practitioner, weekday, start_min, end_min); `closures` (date_from, date_to, label); `blocks` (practitioner nullable = whole practice, date, start_min, end_min, all_day, note).
- `bookings` (id, reference, treatment_id, practitioner_id, date, start_min, duration_min, patient_name, patient_phone, patient_email, is_new_patient, note, gdpr_consent_at, status, manage_token, locale, source online/staff, created_at, updated_at); `booking_events` (booking_id, kind, at, by, detail); `reminders` (booking_id, kind, due_date, sent_at).
- `content` (key, locale, draft_value, published_value, updated_at, published_at); `media` (id, kind, filename, mime, bytes, alt_de, alt_en, credit); `proposals` (id, kind, key, locale, old_value, new_value, reason, status pending/approved/rejected, created_at, decided_at, decided_by).
- `users` (email, password_hash, role, created_at); `sessions` (token, user_id, expires_at); `mail_outbox` (id, to, subject, text, ics, provider, status, created_at).

## Availability and booking rules

- Vienna wall-clock time: dates are YYYY-MM-DD and times are minutes since midnight in Europe/Vienna; "today"/"now" come from a clock converted with `Intl` to Europe/Vienna. Appointments never shift at DST transitions; tests cover spring-forward (2027-03-28) and fall-back (2027-10-31) in Europe/Vienna.
- A slot `[s, s+duration)` exists when the practice is open that weekday and not closed; the practitioner works that weekday; the whole range fits inside one working window (a break or closing ends the window, nothing crosses it); no break, block or closure overlaps; no booking with status requested or confirmed overlaps; `s >= now + lead time`; date within max days ahead; `s` aligned to the slot step (default 15 minutes).
- "Any" picks the first practitioner in configured order with the slot free (and qualified for the treatment when qualifications are set); the patient sees slots free with at least one practitioner.
- Concurrency: booking creation runs in one SQLite IMMEDIATE transaction that re-reads overlaps and inserts only if still free. Two simultaneous requests for one slot: one succeeds, the other gets a conflict; tested with parallel HTTP requests.
- Status flow: requested (online, slot held) -> confirmed (accepted by staff) -> completed / no-show; cancelled from requested or confirmed. Patient reschedule moves the held slot and returns to requested unless auto-accept is on. `autoAccept` setting (default off) confirms immediately.
- Manage token: 32 random bytes in a URL-safe form, bound to one booking, valid through the appointment date; the link is in every patient email.
- Reminder: once, on the Vienna day before the appointment (daily job plus boot catch-up), only confirmed bookings, recorded in `reminders` so restarts never send it twice.

## Legal (Austria) and demo content

- Impressum with ECG section 5 and MedienG section 25 fields (practice/legal name, address, phone, email, professional title, chamber, professional law, supervisory authority, UID when set, media owner and purpose) from structured settings; Datenschutz (DSGVO): controller, purposes and legal bases, booking data categories (name, phone, email, new/returning, note; no health data requested), retention, recipients (hosting, mail provider), rights (Auskunft, Berichtigung, Loeschung, Einschraenkung, Uebertragbarkeit, Widerspruch, Beschwerde bei der Datenschutzbehoerde), cookies and external media.
- Cookie banner: essential only by default; non-essential categories (external media: YouTube, map) default off; changeable through "Cookie-Einstellungen" in the footer; YouTube and the map load only after consent.
- Advertising rules: factual copy, no superlatives or guarantees; a short content guide in the admin and README tells the team.
- Demo data: fictional "Zahnarztpraxis Dr. Muster, Wien": Dr. Maria Muster and Dr. Lukas Berger, a prophylaxis team, invented address and phone (+43 1 555 0100), .example email, 9 treatment areas, Mon-Thu 08:00-12:00 and 13:00-17:00, Fri 08:00-12:00, Austrian holidays, one demo closure. No real patient data; no text, photos or design copied from any other practice's website; other Austrian dental practice sites were looked at for the usual sections only.

## Media and hero video

- Hero background video is a setting: kind (youtube / file / none), YouTube link, video asset, start seconds, loop, poster asset. Edited in `/admin/inhalte`; saving publishes and the hero uses the new source at once.
- YouTube: accepts youtu.be, youtube.com/watch, shorts and embed links, validates the video id; renders a muted, looping, cover-fitted background through the privacy-enhanced `youtube-nocookie.com` player, no controls, under the readable gradient and text; loads only after "Externe Medien" consent (otherwise poster plus "Video laden" button). `prefers-reduced-motion` shows the poster.
- Default demo: the owner-supplied royalty-free link https://youtu.be/jCv3VOH2HHE ("Dental Clinic Dubai | Promo Video | Cinegenic"), recorded in `docs/CREDITS.md` with source and the note to re-check the license before public launch; never downloaded.
- Uploaded file alternative (mp4 or webm, up to 25 MB) served by the app with range support for practices that own a video.
- Other images: generated by us (SVG illustrations, HyperFrames-rendered stills) and listed in `docs/CREDITS.md` as own work; no stock photo without a proper license and credit.

## Accessibility, performance, SEO

- Mobile first, server-rendered HTML, small inline scripts (menu, theme, booking steps, cookie banner), no external fonts (system stack), poster and lazy media.
- WCAG 2.2 AA: landmarks, skip link, visible focus, 4.5:1 contrast in both themes, labelled inputs with inline errors (role=alert, aria-describedby), keyboard-operable booking steps, reduced motion, alt text from the media admin, lang attributes.
- SEO: per-page localized titles and descriptions (editable, seeded), canonical and hreflang de-AT/en, OpenGraph, JSON-LD Dentist (address, geo, phone, opening hours, url) and FAQPage, sitemap.xml with both languages, robots.txt, clean URLs, 404.

## Agent tools and approval

- `agent-tools` registers DSH tools for the frame/box agent; each registration in `ctx.effect`.
- The agent reads content, treatments, hours and settings, and proposes content or settings changes with a reason. Proposals are saved pending; nothing is public until a signed-in person approves it in `/admin/vorschlaege` (diff shown; approve publishes, reject archives). The agent cannot publish, change bookings, read patient data or manage accounts.
- Tested: a tool call creates a pending proposal, the public page does not change, approving it makes the new text public.

## Quality gate and proof

- Tests (node:test, real app boot with throwaway home and SQLite): availability domain rules above, DST both directions, timezone independence under TZ=UTC, America/Los_Angeles, Asia/Tokyo; double booking under two parallel requests; lifecycle and tokens; ICS text; reminder idempotency and timing; mail templates DE/EN; auth, CSRF and first-run setup; content drafts and publish; proposal approval; legal pages; i18n routes; SEO output; YouTube URL parsing and hero output.
- Real boot: `npm start` and frame `npm run dev` in isolated homes under `_testfield`; driven through headless Chrome/CDP (never a capture of the real screen) for the flow checks.
- Screenshots: `docs/screenshots.json` plus `docs/*.png` and `docs/screenshot.png`: every main screen (home with hero video and poster, treatments list and detail, team, practice, contact, FAQ, Impressum, Datenschutz, booking steps, confirmation, manage/cancel, admin login, dashboard, bookings day and week, detail actions, hours/closures, treatments, content editor with hero video setting, proposals, settings), light and dark, desktop 1440 and phone 390.
- README in plain words: what it is, who it is for, how to run and test, how to change texts, media and the YouTube hero link, demo data disclaimer, legal notes, agent tools, credits, screenshots.
- Five engineering books, boundaries decided: Clean Architecture (domain rules and availability in domain modules; HTTP, UI, mail and storage at the edge through ports; dependencies point inward), DDD (one language across code and admin: Termin/booking, Leistung/treatment, Ordinationszeit/opening hours), APOSD (one deep availability module hiding all slot rules; narrow interfaces), Clean Code (small pure functions, one validation place), Pragmatic Programmer (no duplication, tracer-bullet slice per feature, tests first).
- Full gate on z370n; WebBoxes.ai box proof on the sandbox org (dysprosium): create a box from the repo, wait ready, exercise site and admin, delete the box afterwards; report pass/fail per step.
- Registry and site (on branches for your review and publish): in acrylblends.github.io add the new subcategory "Dental Clinic" (slug `dental-clinic`) next to Clinical, Patient software and Medical devices in `src/lib/content.ts` (with a SubcategoryDetail and gallery), add `acrylblends.dental-clinic` under Healthcare > Dental Clinic in `src/lib/placement-map.ts`, set the package keywords and `blend.yaml` category; prepare `registry/blends/acrylblends.dental-clinic` as a filtered copy, run `bun scripts/registry-index.ts registry`.
- Ways of working: work in `_testfield`, never the home folder or `~/.acryl`; commit early; plain dashes; no attribution lines; format before push; branches only.

## Open decisions before coding

1. Booking acceptance: online booking creates a request (slot held; confirmation page and email with ICS and manage link), staff accept -> confirmed email; `autoAccept` setting can confirm immediately (default off). Okay?
2. Mail on WebBoxes: default outbox (nothing leaves; admin sees every mail); real sending when SMTP or Resend env is set (matching WebBoxes names if they exist). Tell me what env a box receives.
3. YouTube hero: privacy-gated (loads after "Externe Medien" consent, poster plus click before), demo uses the owner's link with credits. Confirm this balance.
4. Repo creation timing: the box proof needs the GitHub repo acrylblends/23-dental-clinic; tell me when to push the branch or if you create the repo after the plan go.
