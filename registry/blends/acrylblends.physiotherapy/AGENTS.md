# physiotherapy

A Cordis app on the ACRYL framework: TypeScript that Node 22.19 or newer runs directly (no build step; erasable syntax only, so no enums and no
parameter properties). Every part of it is a Cordis plugin.

## Using the interface is not changing the app

A request to click, open, close, collapse, expand, show, hide, scroll, select or type something on screen ("collapse the left panel", "open Settings",
"click Save", "show the chart", "type milk in the search") is done by operating the interface, never by changing code. Use `.acryl/bin/acryl`:
`look` first (it also says what the ACRYL frame shows), then `act` for anything inside the app's page, and `frame` for the ACRYL frame around the
app, which is not part of the app: its left panel (branches and versions), its right panel (the agents), Build and Preview, and Settings
(`frame close left`, `frame open right`, `frame settings Share`, `frame preview`). Change code only when the person asks to change the app
("add", "build", "make it", "fix", "change how it works").

## The framework's API is in `docs/framework/`

Start at `docs/framework/README.md`; `api/summary.md` is the one-page summary. Read before you write routes: `api/routing.md` (the `Acryl` app), `api/request.md` (`c.req`),
`api/context.md` (`c`), `cordis/validation.md` and `guides/validation.md`, `guides/helpers.md` (`streamSSE`), `concepts/middleware.md`, `cordis/plugin-lifecycle.md` (what a plugin
owns and when it is unloaded), `cordis/mounting.md` and `cordis/node-server.md`. Pages marked "not yet available" describe parts that are not in this app.

The docs write `import { Acryl } from '@acryldev/blends'` and `from '@acryldev/blends/<subpath>'`. In this app the framework is the vendored plugin source in `plugins/router/src`
(read it, do not edit it: a change belongs in ACRYL, upstream), so from a file in `src/` import:

- `../plugins/router/src/index.ts` for `Acryl`, `Context`, `HTTPException`, `connectionOf`, `getConnInfo` and the types;
- `../plugins/router/src/middleware/index.ts` for every middleware (`cors`, `bodyLimit`, `trimTrailingSlash`, `loopbackOnly`, ...);
- `../plugins/router/src/helpers/index.ts` for the helpers and validators (`streamSSE`, `schemaValidator`, `validator`, cookies, `testClient`, ...).
- `../plugins/router/src/core/jsx/index.ts` for `acrylblends/jsx` (`jsx`, `Fragment`, the types), and `.../core/jsx/streaming.ts` for `acrylblends/jsx/streaming`.

**JSX: write `.tsx`.** The scripts in `package.json` run Node.js with `--import ./plugins/node-server/src/register.ts`, which compiles `.tsx` files with this app's own `typescript`; `tsconfig.json` sets `jsx: react-jsx` and `jsxImportSource: #acryl-jsx`, which `package.json`'s `imports` maps to the vendored runtime in `plugins/router`. See `src/about.tsx` (blank template) for a page and `test/app.test.ts` for how it is tested. Render a component with `.toString()` and return it with `c.html(...)`; import `jsx`, `Fragment` and the types from `../plugins/router/src/core/jsx/index.ts` when you need them. A command that starts the app without those scripts (a bare `node src/main.ts`) cannot load a `.tsx` file. Without a build step you can write the call JSX compiles to instead: `jsx('h1', { class: 'title' }, 'Hello')`, children after the props.

**A plugin imports the framework by its package name**: `import { Acryl } from '@acryldev/blends'` (and `acrylblends/<subpath>`, for example
`acrylblends/helpers`), which resolves to the same files as the relative paths above. Only files in `src/` use the relative paths. `App` is the
deprecated name of `Acryl`.

## How a feature is built: a plugin of its own

**Every feature is a Cordis plugin: a folder `plugins/<name>/` with an `index.ts`, plus its row in `blend.yaml`.** Never wire a feature into
`src/app.ts`, `src/routes.ts` or `src/frame.ts`, and never import it there: the row is what starts it. Settings > Plugins lists it, switches it off
and on (`disabled: true` on its row) and shares it, and every version of the app carries it.

When your prompt names this app's builder docs (`acryl_plugin_docs`), read the doc for your task and its verified example before you write the
plugin; they are this section in full.

```ts
// plugins/notes/index.ts
import type { Context } from '@deepseek-ai/cordis'
import { Acryl } from '@acryldev/blends'

export const name = 'notes'               // the folder's name; blend.yaml's row names it
export const inject = ['router']          // services it needs (a name nobody provides leaves it waiting, silently)
export function apply(ctx: Context) {
  const app = new Acryl()
    .get('/', (c) => c.json({ ok: true }))
    .post('/', async (c) => c.json(await c.req.json(), 201))
  ctx.router.route('/notes', app)         // build the whole app first: routes added after route() are not served
}
```

```yaml
# blend.yaml, before the `@acryldev/node-server` row
    - id: notes
      name: notes
```

- Routes are an ordinary `Acryl` app that the plugin mounts once with `ctx.router.route('/notes', app)`; the mount belongs to the plugin and goes
  away when it unloads. The frame that hosts the app in development adds its canvas prefix to every route a plugin mounts: the same plugin
  answers `/notes` under `npm start` and `/app/notes` in the canvas. Write the app's own path, and fetch it from a page by that path
  (`fetch('/notes')`); never put the frame's prefix in a route or a URL.
- A plugin's name is its folder's name. It imports only `@deepseek-ai/cordis` (types), `acrylblends`, `node:*`, its own files, and type-only
  `import type {} from '../home/index.ts'` / `'@acryldev/instance'` for the services those give `ctx`. Never guess another path.
- Something on the first screen (blank template): add `'home'` to `inject` and register a widget in an effect,
  `ctx.effect(() => ctx.home.widget({ id: 'notes', title: 'Notes', render: () => '<ul>...</ul>' }))`; it leaves the page with the plugin.
- Data that must survive a restart goes in a file in `ctx.appInstance.home` (add `'appInstance'` to `inject`), written whole through a temporary
  file and a rename; a variable starts again at every reload. With `plugins/state`: `ctx.state.cell<T>('notes.list', initial)` (add
  `'state'` to `inject`), served as JSON at `/api/state/<key>` and streamed at `/api/state/<key>/events`.
- Test it in `test/<name>.test.ts` without a socket: boot the app as `test/app.test.ts` does and use `app.root.router.request('/notes')`.

## Things that surprise people

- A page mounted at `/x` answers `/x`, not `/x/` (trailing slashes are strict); `trimTrailingSlash()` (middleware) redirects `/x/` to `/x` for GET and HEAD.
- `schemaValidator('json', ...)` needs a JSON `Content-Type`; without it the schema sees `{}`. A failure answers 400 with
  `{ "error": "invalid json", "issues": [{ "message", "path" }] }`: the human text is `issues[0].message`. A `jsonOnly` recipe in `docs/framework/validation.md` answers 415 instead.
- Throw `new HTTPException(404, { message })` for an error response; the body is the message as plain text (use `c.json({ error }, status)` when a page expects JSON).
- Handlers get the request as `c.req`: `c.req.param('id')`, `c.req.query('q')`, `await c.req.json()`, `c.req.raw` for the Web `Request`.
- A server-sent stream is `streamSSE(c, async (stream) => { await stream.writeSSE({ data: JSON.stringify(x) }) ... })`; call `stream.onAbort(cleanup)`.
- `npm run dev` restarts the app whenever a file changes.
- **In ACRYL's chat, the running app is the process that runs you: never stop, kill or restart it.** A saved change in `blend.yaml`, `src/` or `plugins/` reloads the app by itself and the page beside you shows it; a new plugin starts with that reload once its folder and its row are there. If a change does not show, the reload failed: read the error line in the frame's bar or `look` again, don't restart. `.acryl/bin/acryl plugin ...` is not available there, and is not needed.

## Before you say you are done

`npm test` and `npm run check` (type-check) both pass, and `.acryl/bin/acryl look` shows the feature on the page. Put tests in `test/`, written
with `node:test` like `test/app.test.ts`. A failure names the file and the line: fix the cause in the plugin, never the test, and never move the
feature into `src/` to get around it.

## Defaults you can swap

The framework is not rigid. Every choice is a plugin behind a port, and what the app starts with is only a fallback. Name the default before you change it,
and swap it at the one place that mounts it.

| Choice | Default | To swap it |
| --- | --- | --- |
| Records | the `db` port on SQLite (already mounted in the notes and chat templates; elsewhere `npx @acryldev/blends add db`) | mount another provider of `db` in `src/app.ts`; plugins use `ctx.db` and do not change |
| Small state | the `kv` port on one JSON file (`npx @acryldev/blends add kv`) | mount `@acryldev/kv-db` (the same port over `db`) or a provider of your own |
| Server | Node (`@acryldev/node-server`) | mount the adapter of another runtime in `src/app.ts` |
| Window | the browser | `npx @acryldev/blends add desktop` adds an Electron window on the same server |

- **An outside tool** (a database server, a bundler, a router such as Vike) joins the app as a provider: a plugin in `plugins/<name>/` that implements a port and
  passes that port's conformance tests, then `src/app.ts` mounts it. Postgres is such a provider and is not part of this package; add it when the app needs it.
- **The dependency rule:** only the file that mounts a provider imports it; everything else takes the port as an argument or injects it. `npx @acryldev/blends check-deps` enforces it.

## Plugins

There is one plugin folder: `plugins/` at the root of the app. A plugin is a folder `plugins/<name>/` with an `index.ts`. `npx @acryldev/blends add <name>` copies a library
plugin there; a plugin you or an agent write goes there too (the `extensions` plugin installs it into the running app, and `plugins/library.json` lists the copies it must not
install a second time). Do not create `src/plugins/` or `extensions/`.

## The door

The door is a command in this folder, `.acryl/bin/acryl`, that lets you look at and change the running app. The running app writes it, and it reaches only the app running from this folder. Its state (a secret and an audit log) lives under `.acryl/`, which git ignores: never commit it. It is on in development and off with `NODE_ENV=production` or `ACRYL_DOOR=off`; one process at a time serves a folder's door, so a second `npm start` in the same folder stops with a message that says so (the tests set `ACRYL_DOOR=off`). If `.acryl/bin/acryl` is not here, the app is not running: start it with `npm run dev` (in the background) and open its address in a browser.

```
.acryl/bin/acryl brief                      what this app is: its address (curl a new route there), where the docs are, the verbs, and whether a page is open
.acryl/bin/acryl look                       the page as text, with refs (1.1, 1.2, ...): roles, names, values, visible text
.acryl/bin/acryl act click --ref <r>
.acryl/bin/acryl act type --ref <r> --text <t> [--submit] [--no-clear]
.acryl/bin/acryl act select --ref <r> --option <o>
.acryl/bin/acryl act press --key <Enter|Escape|...>
.acryl/bin/acryl act scroll [--ref <r>] --direction up|down [--amount <n>]
.acryl/bin/acryl act wait (--text <t> | --role <role> [--name <n>]) [--gone] [--timeout-ms <ms>]
.acryl/bin/acryl act reload                 reload the page; answers once the new page is back
.acryl/bin/acryl act navigate --path <path> go to another path of the app, e.g. /settings (never another site)
.acryl/bin/acryl plugin list | add <folder> | remove <name> | reload
.acryl/bin/acryl tool list | call --tool <name> --args '<json>'
.acryl/bin/acryl verbs                      the verb list
```

- **Check your own UI work with `look` and `act`.** After you build or change something people see, open the page and use it the way a person would: look, click through the new feature, look again, and say what you saw. A plugin you add, remove or reload with `plugin add|remove|reload` reloads the open pages by itself and the verb answers once they are back; after you change any other file (`src/`, a page) run `act reload`, then `look`. A page is a path of the app: `act navigate --path /demo`.
- The door's page script is added to every HTML page in development, so a page you write needs no tag for `look` and `act` to see it.
- `look` and `act` need the app's page open in a browser (`brief` says `Page: not open` when it is not). Look again before each `act`: refs belong to the latest `look`.
- A password field is not shown and cannot be typed into through the door; sign in by hand, or test the sign-in with a test.
- Every verb takes `--json`. The exit code is 0 for done, 1 when the verb failed, 2 for a usage error and 3 when no app is running in this folder.
- `plugin add plugins/<name>` checks the plugin, installs it and makes it live without a restart (the `extensions` plugin does this; every template that has the door has it, in development only: it is left out with `NODE_ENV=production`). `tool call` reaches only the tools on the door's allowlist (empty by default). On Windows the command is `.acryl\bin\acryl.cmd`.

## This app (physiotherapy): website, booking and practice admin

A Cordis app composed from `blend.yaml`: `db` on SQLite, the services `practice`, `series`, `booking`,
`mail`, `reminders`, `auth`, `box` and `legal`, then the screens `website`, `book-online`, `admin`,
`admin-bookings`, `admin-schedule`, `admin-treatments`, `admin-series`, `admin-content`, `admin-settings`
and `agent-tools`, and `routes` for `/health`. Every feature is its own plugin folder under `plugins/`
with a row in `blend.yaml`.

- `migrations/001-physiotherapy.sql` is the base schema, `002-password-resets.sql` the reset tokens and
  `003-series-prescriptions.sql` adds home-visit treatments and addresses, treatment series and prescriptions; a change is the next numbered file, never an edit.
- `plugins/practice`: settings (practice facts, booking settings, hero video), opening hours, closures, practitioners (therapists with specialisations), schedules, breaks, blocks, treatments (session lengths 30/45/60 minutes, `homeVisit` flag), and the Vienna wall-clock helpers. Other plugins use `ctx.practice` and the type-only import from `plugins/practice/index.ts`.
- `plugins/content`: `catalog.ts` holds every public text in German and English; `ctx.content.all(locale)` reads them, `text(key, locale)` one.
- `plugins/booking/domain.ts` is the pure free-slot engine (no database, no process time zone; Europe/Vienna wall clock). `service.ts` is the booking lifecycle: request, accept, cancel, move, complete, no-show, hold expiry after `holdHours`, the day-before reminder, emails, and the conflict-safe transaction. A booking stores its home-visit address (`visitStreet`/`visitZip`/`visitCity`, required when the treatment has `homeVisit`) and may link to a series (`seriesId`) through `seriesCode` or a new prescription upload. `seed.ts` adds the fictional demo bookings and links one to the demo series.
- `plugins/series`: `ctx.series` owns treatment series (a prescription's sessions, e.g. 6) and the private prescription file in `<app home>/prescriptions/` (mode 0600, never under `/media`). `remainingSessions = max(0, total - counted)` is derived from bookings in `requested`, `confirmed`, `completed` or `no_show`; cancelled and expired bookings release their session, so cancelling and rebooking counts once. Uploads are accepted only when their bytes are PDF (`%PDF-`), JPEG or PNG and at most 5 MB (`MAX_PRESCRIPTION_BYTES`), checked by magic bytes; the original filename is only displayed, the stored name is a UUID plus extension. `init` seeds one fictional demo series with a demo PDF.
- `plugins/box`: `ctx.box.may(request, 'box.admin')` asks the WebBoxes platform through `@acryldev/webboxes-kit` 0.2.1 `permissions.may`; it returns false outside a box (no broker URL and box token), where the admin session cookie decides, and fails closed on any error.
- `plugins/mail`: email templates DE/EN, `.ics` (Europe/Vienna VTIMEZONE), and three providers: WebBoxes mail connector (`WEBBOXES_BROKER_URL` + `WEBBOXES_BOX_TOKEN`), SMTP (`EMAIL_*` or `SMTP_*`), else the local outbox. Every mail is recorded in `mail_outbox`.
- `plugins/legal`: cookie consent (`consent` cookie, `v1-0` essential only / `v1-1` external media). The website gates the YouTube hero and the OpenStreetMap map on it.
- `plugins/auth`: staff accounts (scrypt hashes), cookie sessions (`sid`), password reset tokens (`password_resets` in `002-password-resets.sql`: only a SHA-256 hash, 30 minutes, single use, one request per account per minute, a newer token replaces the older one, `resetPassword` deletes the account's tokens and sessions) and the one-time first-run setup code. On first boot while no account exists it generates a 128-bit code, keeps its SHA-256 hash in `<app home>/setup-code.json`, writes the code to `<app home>/SETUP-CODE.txt` and prints it to the console; `PHYSIO_SETUP_CODE` replaces it. `completeSetup` compares the code in constant time, locks the form for 15 minutes after 5 wrong tries, consumes the code once and refuses setup once an account exists. Never expose the code through any other HTTP route. The reset mail is sent by the admin plugin through `ctx.mail` (outbox, WebBoxes connector or SMTP); the forgot page answers the same for unknown addresses.
- `plugins/website`: layout, all public pages (German at `/`, English at `/en`), SEO, sitemap, robots, `/api/consent`, favicon and hero poster.
- `plugins/book-online`: `/termin` and `/en/booking`, details, confirmation, manage (cancel and reschedule) and the calendar download. Validation lives in the booking service, with its messages surfaced through the content keys.
- `plugins/admin` (shell, sign-in, first-run setup, dashboard and the hero YouTube link), `admin-bookings` (day/week/list, detail actions, new booking), `admin-schedule` (opening hours, closures, blocks, practitioner schedules), `admin-treatments` (`/admin/leistungen`), `admin-content` (`/admin/inhalte` texts DE/EN, hero source and upload, `/admin/vorschlaege` approvals), `admin-settings` (`/admin/einstellungen` practice/legal/booking settings, practitioner profiles at `/admin/einstellungen/behandler/:id` and new ones at `/admin/einstellungen/behandler/neu` via `practice.createPractitioner` which derives the id from the name and makes it unique, team accounts, and demo data cleanup via `booking.deleteDemoBookings` and `series.deleteDemoSeries`). `admin-series` serves `/admin/serien` (list with total, counted and remaining sessions) and `/admin/serien/verordnung/:id`: the prescription download is allowed only for a signed-in admin session or, inside a box, `ctx.box.may(request, 'box.admin')`; every other caller gets 403. Admin forms need `origin: 'http://localhost'` in tests (csrf).
- `plugins/agent-tools` has two faces over `buildOperations(deps)`: HTTP operations under `/operations/<name>` (declared in `blend.yaml` `spec.offers.operations` with `/app/operations/<name>` paths, which a WebBoxes box agent calls with `app_actions`/`app_do`), and DSH tools registered in the frame chat's `tools` registry through `ctx.inject(['tools'], ...)` (`buildAgentTools(deps)` is exported for tests). In a box (`WEBBOXES_BROKER_URL` and `WEBBOXES_BOX_TOKEN` set) `operationsApp` serves the HTTP operations through `@acryldev/webboxes-kit` 0.2.1: it registers them with `kit.boxes.offer` and calls `kit.handle(c.req.raw)`, so the kit verifies the broker's signed call with `WEBBOXES_WEBHOOK_SECRET` at both `/operations/<name>` and the mounted `/app/operations/<name>`, refuses an unsigned or wrongly signed call with one generic 401 and keeps the replay window. The box agent's direct loopback call (loopback peer and loopback Host, no signature), a matching `PHYSIO_OPERATIONS_TOKEN` bearer/header token outside or inside a box, and a call accepted by the one-release `WEBBOXES_ALLOW_UNSIGNED_CALLS=1` flag (all three signature headers absent and envelope org present; partial or wrong signatures are still refused, and the public gate strips every `webboxes-*` header) run the same operations directly. Signed requests keep the 400 input errors (via a sentinel that `handleKit` unwraps), the 64000-character body cap and the pending cap: at most 50 pending proposals (new ones refused until some are decided), content values at 20000 characters, settings at 300. Proposals live in the `proposals` table and are applied only by a person approving them in `/admin/vorschlaege`.
- Uploaded media (hero video) lives in `<app home>/media` and is streamed at `/media/<file>` with byte ranges (createReadStream, never readFileSync of the whole file). When the frame or a WebBoxes box serves the app under `/app`, pages rewrite root-relative links and forms under `/app` and redirects keep the prefix; never hardcode `/app` in a plugin's own paths.
- Tests are `test/*.test.ts` with node:test; `test/support.ts` boots the whole app on a fresh SQLite file in a throwaway home. Never use the process time zone for appointment logic: pass explicit dates/times or `ctx.practice.nowParts`. `npm run test:tz` runs the suite under TZ=UTC, America/Los_Angeles and Asia/Tokyo.
- Gallery screenshots: start the app on a fresh database with `PHYSIO_DB=<file>` and run `BASE_URL=http://127.0.0.1:3345 PHYSIO_DB=<file> PHYSIO_SETUP_CODE=... node scripts/screenshots.mjs`; it writes `docs/*.png` and `docs/screenshots.json` through headless Chrome (CDP). Because the default database is `data/physiotherapy.sqlite` and persists, pass a fresh `PHYSIO_DB` for the setup page and password reset shots; the script reads the emailed reset link from the outbox with `node:sqlite`. Setup guides for onboarding a practice: `docs/setup-de.md` (German, main) and `docs/setup-en.md`, both linked from `README.md`.

## Before you ship

- Install `npm ci --omit=dev`, start with `NODE_ENV=production npm start` (`typescript` stays a runtime dependency: it compiles `.tsx` at start). `PORT` chooses the port; listen on `127.0.0.1` unless `HOST=0.0.0.0` in a container.
- Put the SQLite file outside the code folder (`PHYSIO_DB=/var/lib/physiotherapy/physiotherapy.sqlite`) and back it up. Back up `<app home>/prescriptions/` too: the series rows point at those private files.
- Behind an HTTPS reverse proxy set `TRUST_PROXY=1` and `PUBLIC_ORIGIN=https://your.site`, so cookies are `Secure`, csrf accepts form posts and links in emails are absolute.
- Mail: the outbox is the default and nothing leaves the server; on WebBoxes a box's broker credential selects the mail connector (Gmail connected for the organization and allowed for the box with "may send"); otherwise set the SMTP environment variables.
- `npm test` includes `test/server.test.ts`, which starts the real server and stops it with SIGTERM and SIGINT; keep it passing if you change `src/main.ts`.
