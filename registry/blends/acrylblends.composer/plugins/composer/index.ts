/**
 * The composer page (`/composer`): the number system on screen.
 *
 * One page, three panels: the circle of fifths (pick a key), the key (its chords, its modes, its neighbours), and the
 * pack (search by shape or by name, hear it, keep it in a progression). Everything is in numbers; letter names are a
 * second line of text.
 *
 * The page is plain HTML and one hand-written module, served from this folder: no build step, so it runs the same in
 * the ACRYL frame (at `/app/composer`) and on the app's own server. The mount prefix is read from the request path
 * and handed to the script as `window.__BASE__`, so no URL in the page names `/app`.
 */
import { readFile } from 'node:fs/promises'
import { Acryl } from '@acryldev/blends'
import type { Context } from '@deepseek-ai/cordis'

export const name = 'composer'
export const inject = ['router', 'home'] as const

const here = new URL('./', import.meta.url)
const PAGE = '/composer'

/** The page's own mount prefix, from the path the request arrived at: `/app/composer` → `/app`. */
function baseOf(pathname: string): string {
  return pathname.endsWith(PAGE) ? pathname.slice(0, -PAGE.length) : ''
}

const escape = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)

function shell(base: string): string {
  const b = escape(base)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ACRYL Composer</title>
<script src="${b}/appearance.js"></script>
<link rel="stylesheet" href="${b}${PAGE}/app.css">
<script>window.__BASE__ = ${JSON.stringify(base)}</script>
</head>
<body>
<header class="bar">
  <h1>ACRYL Composer</h1>
  <p class="hint">1 = C … 12 = B, sharps only. Click the wheel to pick a key; everything else follows.</p>
</header>
<main class="layout">
  <section class="panel wide roll-panel">
    <div class="roll-head">
      <h2>Now playing <span id="roll-label" class="muted">· nothing yet</span></h2>
      <span class="muted small">notes fall onto the number they belong to</span>
    </div>
    <canvas id="roll" height="170"></canvas>
    <div id="keys12" class="keys"></div>
  </section>
  <section class="panel wheel-panel">
    <h2>Circle of fifths</h2>
    <div id="wheel"></div>
    <div class="row">
      <label>Key <select id="root"></select></label>
      <label>Mode <select id="mode"><option value="major">major</option><option value="minor">minor</option></select></label>
    </div>
    <div id="keyline" class="keyline"></div>
    <div class="row">
      <button id="play-scale" type="button">Play the scale</button>
      <button id="play-chord" type="button">Play the tonic chord</button>
    </div>
  </section>

  <section class="panel">
    <h2>The key <span id="key-title" class="muted"></span></h2>
    <div class="row">
      <label class="toggle"><input id="sevenths" type="checkbox" checked> sevenths</label>
      <label>Scale <select id="scale"></select></label>
    </div>
    <table id="chords" class="grid"><thead><tr><th>deg</th><th>chord</th><th>numbers</th><th>from root</th><th></th></tr></thead><tbody></tbody></table>
    <h3>Modes on this root</h3>
    <table id="modes" class="grid"><thead><tr><th>deg</th><th>mode</th><th>root</th><th>parent</th></tr></thead><tbody></tbody></table>
    <h3>Progressions</h3>
    <div id="progressions" class="chips"></div>
  </section>

  <section class="panel">
    <h2>Pack</h2>
    <div class="row">
      <input id="pack-search" type="search" placeholder="numbers (1,5,8,12) or a name (Bb7)">
      <button id="pack-go" type="button">Find</button>
    </div>
    <p id="pack-status" class="muted"></p>
    <div id="pack-results" class="results"></div>
    <h3>Scales for a chord</h3>
    <div class="row">
      <input id="chord-input" type="text" placeholder="1,5,8,12 or Bb7">
      <button id="chord-go" type="button">Scales</button>
    </div>
    <div id="chord-scales" class="results"></div>
  </section>

  <section class="panel wide">
    <h2>Progression <span id="prog-count" class="muted"></span></h2>
    <div id="progression" class="chips"></div>
    <div class="row">
      <button id="play-prog" type="button">Play</button>
      <button id="clear-prog" type="button">Clear</button>
      <button id="export-prog" type="button">Export MIDI</button>
    </div>
  </section>
</main>
<script type="module" src="${b}${PAGE}/app.js"></script>
</body>
</html>`
}

const asset = (file: string) => readFile(new URL(file, here), 'utf8')

export function apply(ctx: Context): void {
  const app = new Acryl()
    .get(PAGE, (c) => c.html(shell(baseOf(new URL(c.req.url).pathname)), 200, { 'cache-control': 'no-store' }))
    .get(`${PAGE}/app.js`, async (c) =>
      c.body(await asset('app.js'), 200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }),
    )
    .get(`${PAGE}/roll.js`, async (c) =>
      c.body(await asset('roll.js'), 200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }),
    )
    .get(`${PAGE}/app.css`, async (c) =>
      c.body(await asset('app.css'), 200, { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'no-store' }),
    )
  ctx.router.route('/', app)

  // A way in from the first screen. The link is relative, so it lands under the frame's prefix too.
  ctx.effect(() =>
    ctx.home.widget({
      id: 'composer',
      title: 'Composer',
      render: () => '<p>Pick a key, browse its chords and modes, and play the Unison pack by shape.</p><p><a href="composer">Open the composer →</a></p>',
    }),
  )
}
