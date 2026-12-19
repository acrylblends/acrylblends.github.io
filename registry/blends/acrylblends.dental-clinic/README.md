# Dental Clinic

A dental practice as one ACRYL Blend: a public website in German (at `/`) and English (at `/en`), online booking for patients, and a practice admin behind sign-in for the team.

The demo content is the fictional "Zahnarztpraxis Dr. Muster, Wien": every person, address, phone number, price and appointment is invented. No real patient data is used anywhere. The Blend is the template a real practice is built from: facts, texts, treatments and media are changed for the practice without editing code.

**Setting up a practice:** [Einrichtung auf Deutsch](docs/setup-de.md) · [Setup in English](docs/setup-en.md) - a step-by-step guide with screenshots (create the box, read the setup code, create the admin, enter facts, hours, team and treatments, load the hero video, accept the first booking) for setting up a practice in 2 to 3 hours.

Built on the ACRYL framework (create-blends 1.7.55; the Blend carries the library plugins of @acryldev/blends 1.7.55), one Cordis plugin per feature, SQLite through the `db` port.

## What is in this Blend

- **Public website** (`website`, `legal`): home with the editable hero video, the practice promise, treatments, team, opening hours and emergency box, FAQ and contact; treatments list and detail pages (checks-ups, hygiene, fillings, root canal, implants, aesthetics, children, anxious patients, emergencies); team, practice and equipment, new patients, insurance (Kassen, Wahlarzt, private), contact with map and directions, FAQ; Imprint (ECG and MedienG fields), privacy policy (DSGVO including booking data) and cookie settings. German is the default, English the second language. Light and dark theme, WCAG AA styling, sitemap, robots, `Dentist` and `FAQPage` structured data. The emergency treatment shows the phone number instead of the booking form.
- **Online booking** (`book-online` + `booking`): `/termin` in German, `/en/booking` in English. Treatment (with its own duration), practitioner or "any", a free slot computed from opening hours, practitioner schedules, breaks, blocked times, closures and existing bookings, then name, phone, email, new or returning patient, an optional note and a GDPR consent checkbox. No medical history is asked. A confirmation page and an email with a calendar file (`.ics` for Europe/Vienna) and a manage link follow; the manage page cancels or reschedules the appointment. Online requests hold their slot until the team accepts, for 48 hours by default; an unanswered request is released automatically with an email to the patient. Confirmed appointments get a reminder the day before. Two simultaneous requests for one slot cannot both succeed.
- **Practice admin** (`admin`, `admin-bookings`, `admin-schedule`): first-run setup at `/admin/einrichten` creates the first team account only while no account exists; sign-in at `/admin/anmeldung`; password reset by emailed link (`/admin/passwort-vergessen`, `/admin/passwort-neu`: random token of 32 bytes stored only as SHA-256 hash, single use, 30 minutes, at most one mail per account per minute, a newer link invalidates the older one, a successful reset signs out every session; sent through the configured mail provider, so in the local outbox nothing leaves the machine); dashboard with today's appointments, open requests and the hero video's YouTube link; bookings day view (practitioner columns with time-positioned appointments, breaks and blocks), week view and list with filters; booking detail with accept, cancel (with a reason), move (date, time, practitioner, treatment), complete and no-show; a new booking entered by the practice; opening hours per weekday, closures and holidays, blocked times, and each practitioner's working hours with breaks. Changes apply to online booking at once.
- **Mail** (`mail`): patient emails in German and English with the calendar file. Providers, in order: the WebBoxes mail connector when the box has a broker credential (`WEBBOXES_BROKER_URL` and `WEBBOXES_BOX_TOKEN`, with Gmail connected for the organization and allowed for the box including "may send"), SMTP from the environment (`EMAIL_HOST`/`EMAIL_PORT`/`EMAIL_USER`/`EMAIL_PASSWORD`/`EMAIL_SENDER`, or `SMTP_*`), otherwise the local outbox. In the outbox nothing leaves the server; every mail is stored in `mail_outbox` and the admin dashboard says so. Incoming mail (a box's own address through `box_mail_set`, which goes to its agent) is not part of this slice.
- **Reminders** (`reminders`): a timer runs the time-driven work (`ctx.booking.tick`) on start and every minute: release expired holds, send the day-before reminder once per confirmed booking.
- **Content and media admin** (`admin-content`): `/admin/inhalte` edits every page and text in German and English by group, live at once; the hero section takes a YouTube link, an uploaded mp4/webm (up to 25 MB, stored in the app home `media/` folder and served with byte ranges) or none, with start second and loop; `/admin/vorschlaege` shows the agent's proposals with old and new value and approves (publishes or applies) or rejects them.
- **Treatments admin** (`admin-treatments`): `/admin/leistungen` edits each treatment's German and English name and description, duration, cost note, online booking, emergency-only, active and order, and adds new treatments.
- **Settings and team** (`admin-settings`): `/admin/einstellungen` edits the practice facts and legal fields (imprint, contact, map coordinates), the practitioner profiles (name, title, roles, focus areas and biographies in German and English, allowed treatments, order, active; new profiles at `/admin/einstellungen/behandler/neu` get an id derived from the name and their working hours are then set under Zeiten & Sperren), the booking rules (lead time, horizon, slot step, hold hours, reminder days, auto-accept), creates team accounts with a role (new accounts can sign in at once), and removes the seeded fictional demo appointments without touching real ones.
- **Agent tools** (`agent-tools`): the same five operations, `site.overview`, `site.get_content`, `site.list_proposals`, `site.propose_content_change` and `site.propose_settings_change`, reach agents two ways. A WebBoxes box agent sees them through `blend.yaml` `spec.offers.operations` (`app_actions`, then `app_do` POST to `/app/operations/<name>` with a JSON body). The ACRYL frame chat agent gets them as DSH tools (`site_overview`, `site_get_content`, ...) in the frame's `tools` registry. The read operations return the site, content, treatments and settings; the propose operations store pending proposals in `proposals`, at most 50 pending at once, with at most 20000 characters per content value (300 per setting). Nothing the agent proposes is public until a signed-in person approves it in `/admin/vorschlaege`; the agent cannot publish, change bookings, read patient data or manage accounts.
- **Who may call the HTTP operations**: only the box agent's direct loopback call inside the box, a broker call with a valid signature, or a matching token. In a box the operations are served by `@acryldev/webboxes-kit` 0.2.1 `kit.handle` (registered with `kit.boxes.offer`): it verifies the broker's signed call with `WEBBOXES_WEBHOOK_SECRET` at both `/operations/<name>` and the app's mounted `/app/operations/<name>` (WebBoxes spec TD-013: HMAC-SHA256 under a derived key over method, path, body hash, call id, timestamp and the four `webboxes-*` envelope headers, 300-second window, in-memory replay protection) and answers every refused call with one generic 401. A forged envelope, a changed body or path, a wrong secret, a partly present signature or an old timestamp is refused. With `WEBBOXES_ALLOW_UNSIGNED_CALLS=1` (one-release compatibility) an unsigned call is accepted only when all three signature headers are absent and the envelope still carries an org; the public gate strips every `webboxes-*` header from visitors. Outside WebBoxes (local development and the app's own server) the operations are off unless `DENTAL_OPERATIONS_TOKEN` is set, and then only a request with that token (`Authorization: Bearer <token>` or `x-dental-operations-token`, compared in constant time) is accepted. The operations answer at `/operations/<name>` on the app's own server and at `/app/operations/<name>` inside the frame or a box.

Not yet built: incoming mail to a box's own address through `box_mail_set` (which goes to the box's agent), editing the other images and their alt texts, deleting accounts or changing the role of an existing account.

## Plugins

Every feature is a folder `plugins/<name>/` with a row in `blend.yaml`:

| Plugin | Owns |
| --- | --- |
| `practice` | Service: settings, opening hours, closures, practitioners, schedules, breaks, blocks, treatments; validation; Vienna time helpers |
| `content` | Service: every public text in German and English (`catalog.ts`), seeded from the catalog, editable later in the admin |
| `booking` | Service: the pure free-slot engine (`domain.ts`), booking lifecycle, hold expiry, day-before reminders, conflict-safe transaction, calendar file |
| `mail` | Service: patient email templates, `.ics`, outbox, WebBoxes connector and SMTP providers |
| `reminders` | The timer that calls `booking.tick` |
| `auth` | Team accounts (scrypt hashes) and cookie sessions |
| `legal` | Cookie consent state (essential only by default; external media off until agreed) |
| `website` | Every public page, the layout, hero video, SEO, sitemap, robots and the consent endpoint |
| `book-online` | The patient booking flow, confirmation, cancel and reschedule pages, calendar download |
| `admin` | Admin shell (layout, navigation, session guard, csrf), sign-in and first-run setup, dashboard with the hero video link |
| `admin-bookings` | Day, week and list views, booking detail and actions, new booking |
| `admin-schedule` | Opening hours, closures, blocks, practitioner schedules and breaks |
| `admin-treatments` | Treatments list and editor |
| `admin-content` | Text editor DE/EN, hero video source and upload, proposals approval |
| `admin-settings` | Practice and legal facts, practitioner profiles (edit and add), booking rules, team accounts, demo booking cleanup |
| `agent-tools` | Agent read tools and change proposals waiting for a person's approval; HTTP operations served through `@acryldev/webboxes-kit` 0.2.1 `kit.handle` in a box |

The library plugins (`db`, `db-sqlite`, `router`, `node-server`, `door`, `extensions`, `manifest`, `node-server`, `page`, `plugin-share`, `sandbox`, `save`, `web-server`) come from the create-blends template.

## Run it

Node.js 22.19 or newer (no build step).

```sh
npm install
npm start        # prints its address, normally http://127.0.0.1:3100
npm test         # all tests, no port or credentials needed
npm run test:tz  # the same tests under TZ=UTC, America/Los_Angeles and Asia/Tokyo
npm run check    # type-check and dependency check
npm run dev      # inside the ACRYL frame (npm run desktop for an Electron window)
```

Open the printed address. The first visit to `/admin/anmeldung` sends you to `/admin/einrichten` to create the first admin account. That page asks for the one-time setup code. The code is generated on first boot (128 random bits, kept only as a SHA-256 hash in `setup-code.json` in the app home) and shown where the owner can read it: in the console and box log as `dental-clinic: first-run setup code: ...`, and in the file `SETUP-CODE.txt` in the app home (on WebBoxes.ai it is also written to the top of the box's files, because `box_file_read` cannot reach the hidden app home; read it as `SETUP-CODE.txt`). Set `DENTAL_SETUP_CODE` before the first start to choose the code instead. The code is single use and removed after the first account (setup is closed from then on); five wrong tries lock the form for 15 minutes, and the comparison is constant time.

Data lives in the app home (`.acrylblends/` in the app folder) and the SQLite file `data/dental-clinic.sqlite`. Settings:

| Variable | Meaning |
| --- | --- |
| `ACRYLBLENDS_PORT` | Port to listen on (default: a stable port for the folder) |
| `ACRYLBLENDS_HOME` | Pin the app home (isolated runs, tests) |
| `DENTAL_DB` | The SQLite file (default `data/dental-clinic.sqlite`) |
| `DENTAL_SETUP_CODE` | Use this value as the one-time first-run setup code instead of a generated one (before the first account exists) |
| `DENTAL_OPERATIONS_TOKEN` | Outside WebBoxes, enable the HTTP agent operations only for requests presenting this token |

| `PUBLIC_ORIGIN` | Public address such as `https://praxis.example` for canonical links, sitemap and links in emails |
| `TRUST_PROXY=1` | Behind an HTTPS reverse proxy: secure cookies and forwarded origin |
| `REMINDER_INTERVAL_MS` | Interval of the reminder and hold-expiry pass (default 60000) |
| `WEBBOXES_BROKER_URL`, `WEBBOXES_BOX_TOKEN` | Set by a WebBoxes box; selects the WebBoxes mail connector |
| `WEBBOXES_WEBHOOK_SECRET` | Set by a WebBoxes box; base64 per-box secret that verifies signed broker operation calls (TD-013) |
| `WEBBOXES_ALLOW_UNSIGNED_CALLS=1` | Transitional: accept a broker call with no signature headers and an envelope org instead of a signature (never a partly signed or wrong-signed call) |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURE`, `EMAIL_USER`, `EMAIL_PASSWORD`, `EMAIL_SENDER` (or `SMTP_*`) | SMTP fallback when no box credential is present |

`SETUP-CODE.txt` is listed in `.gitignore`; it is never committed or included in an export.

The demo database seeds itself on first start: the demo practice, three practitioners, nine treatments, opening hours, schedules with lunch breaks, Austrian holidays and closures, a demo block, the content catalog and a set of fictional demo bookings on the next open days. The demo bookings are removed in the admin under Einstellungen > Demo-Daten (or by deleting the SQLite file to start over; stop the app first).

## The hero video

The home page hero plays a background video from a YouTube link. The link is a setting (`site.hero`); the demo starts with the owner-supplied royalty-free video <https://youtu.be/jCv3VOH2HHE> ("Dental Clinic Dubai | Promo Video | Cinegenic"). In the admin dashboard the field "YouTube-Link" replaces it and the hero uses the new video at once; saving an empty link removes the video and shows the designed gradient artwork.

For privacy the video is embedded from `youtube-nocookie.com`, muted and looped, and only loads after the visitor agrees to external media in the cookie banner or on the cookie page. Before that, and when the system asks for reduced motion, the visitor sees the designed hero artwork and a "Video laden" button. The same gate applies to the OpenStreetMap map on the contact page.

In `/admin/inhalte` the hero source can be switched to an uploaded mp4 or webm file (up to 25 MB, stored in the app home under `media/` and served with byte ranges), a YouTube link, or no video at all, with start second and loop. The dashboard's quick field changes the YouTube link alone.

## Legal and content notes

- The imprint carries the ECG section 5 and MedienG section 25 fields (owner, address, contact, professional title, chamber, professional law, supervisory authority, UID when set, purpose) from the practice settings. The privacy policy covers the DSGVO duties including the booking data; the cookie banner defaults to essential storage only.
- Seed copy is factual: no superlatives and no promises of treatment results. Keep it that way when adapting it for a practice; Austrian dental advertising rules are strict about both.
- Demo prices, opening hours, holidays and the practice address are invented and marked as demo in the footer and on the legal pages. No text, photo or design was copied from any real practice website.
- Replace the demo facts with the practice's own before making the site public.

## Tests and screenshots

`npm test` boots the whole app in process on a fresh SQLite file and covers: the availability engine (durations, window edges, breaks, practice-wide breaks, blocks, closures, weekends, lead time, hold rules, "any" and qualifications, DST spring-forward and fall-back in Europe/Vienna, independent of the process time zone), booking lifecycle and emails, simultaneous requests for one slot (service and HTTP), hold expiry, the day-before reminder, validation, the manage token and calendar file, team accounts, password reset (neutral answer, hashed single-use token, 30-minute expiry, cooldown, invalidation by a newer link, session sign-out), every public page in both languages, cookie consent and consent-gated media, sitemap and robots, the admin first-run setup and sign-in, all booking actions, staff booking, schedule/closure/block edits, the hero video link, the content editor, the hero upload and streamed media byte ranges, treatments editing, practice and booking settings, team accounts, practitioner profile editing and adding a fourth profile with its own working hours (public team page and allowed treatments), demo booking cleanup, the setup code (missing, wrong, lockout, accepted, single use, env override, box workspace file), the agent tools and their HTTP operations (401 without or with a wrong credential, signed broker calls accepted at `/operations/<name>` and `/app/operations/<name>` through the kit, unsigned call refused, forged envelope and changed body or path refused, old timestamp refused, replay refused, unsigned compatibility flag, token, 50 pending cap, size limits), and the proposals approval flow. `test/server.test.ts` starts the real server on a port and stops it with SIGTERM and SIGINT.

Screenshots are taken from a running app with headless Chrome over the DevTools protocol (`scripts/screenshots.mjs`): `docs/screenshot.png` is the card image and `docs/screenshots.json` lists the gallery (48 screens: home in light and dark, the video after consent, every public page, the booking steps and manage pages, the admin views including first-run setup, a practitioner profile, adding a practitioner and the password reset pages, phone 390 px and desktop 1440 px). Start it on a fresh database and pass `DENTAL_DB` (the app's SQLite file) so the script can read the emailed reset link from the outbox; without it the reset form screenshot is skipped. The setup guides [docs/setup-de.md](docs/setup-de.md) and [docs/setup-en.md](docs/setup-en.md) use the same images.

## Credits

See [docs/CREDITS.md](docs/CREDITS.md). All artwork in the site (tooth mark, hero poster, icons) is generated SVG in this repository; the hero video is an embedded YouTube link, never downloaded.

## How the boundaries were decided

The five engineering books listed in the repository instructions decided the boundaries: Clean Architecture (domain rules in `plugins/practice`, `plugins/content` and `plugins/booking/domain.ts`; HTTP, HTML, SQL and mail at the edges through services and ports; dependencies point inward), DDD (one vocabulary across code and admin; Termin/booking, Leistung/treatment, Ordinationszeit/opening hours), APOSD (one deep availability module `computeSlots` hiding all slot rules behind a small input), Clean Code (small pure functions, one validation place per rule), Pragmatic Programmer (no duplication, a tracer-bullet slice per feature, tests first for the slot rules).

## License

MIT, as in `blend.yaml`.
