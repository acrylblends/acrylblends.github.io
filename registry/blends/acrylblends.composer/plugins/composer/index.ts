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
import { createRequire } from 'node:module'
import { type Context as CordisContext, Service } from '@deepseek-ai/cordis'
import type {} from '../harmony/index.ts'
import type {} from '../state/src/index.ts'
import { MOODS, clampBpm } from './moods.js'
import { Acryl } from '@acryldev/blends'
import type { Context } from '@deepseek-ai/cordis'

export const name = 'composer'
export const inject = ['router', 'home', 'state', 'harmony'] as const

// `@tonejs/midi` is CommonJS, so read it through require under Node's ESM interop.
const { Midi } = createRequire(import.meta.url)('@tonejs/midi') as typeof import('@tonejs/midi')

const here = new URL('./', import.meta.url)
/** The documentation portal, served from the repo's docs/ folder: the same files the registry copies. */
const docsDir = new URL('../../docs/', import.meta.url)
/** The brand assets: the logo the app, the docs and the store page all use. */
const assetsDir = new URL('../../assets/', import.meta.url)

/** A command from the agent: the page watches `composer.command` and applies it. */
export interface ComposerCommand {
  /** Bumped on every command, so the page can tell a new one from the current value. */
  readonly id: number
  readonly type: 'none' | 'progression' | 'mood' | 'sketch' | 'play' | 'stop'
  readonly root?: number
  readonly mode?: 'major' | 'minor'
  readonly bpm?: number
  readonly mood?: string
  readonly chords?: { label: string; numbers: number[] }[]
  readonly play?: boolean
  readonly style?: string
  readonly scaleId?: string
  readonly label?: string
  readonly melody?: { midi: number; time: number; duration: number }[]
}

/** `ctx.composer`: what the agent can ask the page to do. */
export class Composer extends Service {
  private readonly command: { get(): ComposerCommand; set(value: ComposerCommand): void }

  constructor(ctx: CordisContext) {
    super(ctx, 'composer')
    const cell = ctx.state.cell<ComposerCommand>('composer.command', { id: 0, type: 'none' })
    this.command = {
      get: () => cell.get(),
      set: (value) => cell.set(value),
    }
  }

  /** Send a command to every open page. */
  send(command: Omit<ComposerCommand, 'id'>): ComposerCommand {
    const next = { ...command, id: this.command.get().id + 1 }
    this.command.set(next)
    return next
  }

  /** The chords of a mood on a root, for the agent. */
  moodChords(root: number, moodId: string): { chords: { label: string; numbers: number[] }[]; bpm: number; scaleId: string } | null {
    const mood = MOODS.find((candidate) => candidate.id === moodId)
    if (mood === undefined) return null
    const key = this.ctx.harmony.key(root as never, mood.scaleId === 'major:5' ? 'minor' : 'major', mood.scaleId)
    const rows = key.sevenths
    const chords = mood.degrees
      .map((degree) => rows[degree])
      .filter((row) => row !== undefined)
      .map((row) => ({ label: `${row.roman} ${row.symbol}`, numbers: row.numbers }))
    return { chords, bpm: clampBpm(mood.bpm), scaleId: mood.scaleId }
  }

  last(): ComposerCommand {
    return this.command.get()
  }

  /** The moods the page offers, for the agent to choose from. */
  moods(): { id: string; label: string; bpm: number; scaleId: string }[] {
    return MOODS.map((mood) => ({ id: mood.id, label: mood.label, bpm: mood.bpm, scaleId: mood.scaleId }))
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    composer: Composer
  }
}
const PAGE = '/composer'

/** The page's own mount prefix, from the path the request arrived at: `/app/composer` → `/app`. */
function baseOf(pathname: string): string {
  // Served at `/composer` (a deep link) or at the app's root: the root is where the mount prefix lives.
  if (pathname.endsWith(PAGE)) return pathname.slice(0, -PAGE.length)
  const trimmed = pathname.replace(/\/+$/, '')
  return trimmed === '' ? '' : trimmed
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
<link rel="icon" href="${b}/logo.png" type="image/png">
<script src="${b}/appearance.js"></script>
<link rel="stylesheet" href="${b}${PAGE}/app.css">
<script>window.__BASE__ = ${JSON.stringify(base)}</script>
</head>
<body>
<div id="tour-box" class="tour-box">
  <p id="tour-text"></p>
  <div class="row"><button id="tour-next" type="button" class="primary">Next</button><button id="tour-skip" type="button">Skip</button><span id="tour-count" class="muted small"></span></div>
</div>

<div id="palette" class="palette" hidden>
  <div class="palette-box" role="dialog" aria-label="Commands">
    <input id="palette-input" type="text" placeholder="type a command…" autocomplete="off" aria-label="Commands">
    <div id="palette-list" class="palette-list"></div>
  </div>
</div>

<div class="shell">
  <aside class="side">
    <a class="side-brand" href="#/compose"><img class="logo" src="${b}/logo.png" alt="" width="26" height="26"> ACRYL Composer</a>
    <nav id="screens" aria-label="Screens">
      <a href="#/compose" data-screen="compose">Compose</a>
      <a href="#/identify" data-screen="identify">Identify</a>
      <a href="#/hook" data-screen="hook">Hook</a>
      <a href="#/chart" data-screen="chart">Chart</a>
      <a href="#/pack" data-screen="pack">Pack</a>
    </nav>
    <div class="side-search"><input id="screen-search" type="search" placeholder="search…" aria-label="Search screens"></div>
    <button id="palette-open" type="button" class="side-tour">Commands ⌘K</button>
    <button id="tour" type="button" class="side-tour">Show me</button>
    <button id="focus" type="button" class="side-tour" aria-pressed="false">Focus</button>
    <div class="segmented" id="mode-switch" role="group" aria-label="Controls">
      <button type="button" data-mode="simple" class="on">Simple</button>
      <button type="button" data-mode="full">Full</button>
    </div>
    <a class="side-docs" href="docs">Documentation →</a>
  </aside>

  <main id="screens-main">
    <div class="context-bar" aria-label="Context">
      <label>key <select id="root" data-primary></select></label>
      <label>mode <select id="mode" data-primary><option value="major">major</option><option value="minor">minor</option></select></label>
      <span id="context-key" class="muted small"></span>
      <span class="context-rest">style <strong id="context-style">—</strong> · <strong id="context-bpm">100</strong> BPM</span>
    </div>
    <section class="screen" data-screen="compose">
      <header class="screen-head">
        <h1>Compose</h1>
        <p class="hint">Pick a key on the wheel, read its chords and modes, play them, and keep what you like in the progression.</p>
      </header>
      <section class="panel wide roll-panel">
        <div id="prompter" class="prompter"><span class="now">—</span><span class="next muted">press play</span></div>
        <div class="roll-head">
          <h2>Now playing <span id="roll-label" class="muted">· nothing yet</span></h2>
          <span class="muted small">notes fall onto the number they belong to</span>
        </div>
        <canvas id="roll" height="170"></canvas>
        <div id="keys12" class="keys"></div>
        <div id="picked" class="chips picked"></div>
        <div class="roll-foot">
          <div id="drop" class="drop">Drop a <code>.mid</code> to hear it in numbers, or <label class="pick">choose a file<input id="midi-file" type="file" accept=".mid,.midi" hidden></label></div>
          <button id="pick" type="button" class="pick-notes">pick notes</button>
        </div>
      </section>

      <div class="grid">
        <section class="panel wheel-panel">
          <h2>Circle of fifths</h2>
          <div id="wheel"></div>
          <div id="keyline" class="keyline"></div>
          <div class="row">
            <button id="play-scale" type="button" class="advanced">Play the scale</button>
            <button id="play-chord" type="button" class="advanced">Play the tonic chord</button>
          </div>
        </section>

        <section class="panel key-panel">
          <h2>The key <span id="key-title" class="muted"></span></h2>
          <div class="row">
            <label class="toggle"><input id="sevenths" type="checkbox" checked> sevenths</label>
            <label>Scale <select id="scale"></select></label>
            <label>stack <select id="stack"><option value="thirds">thirds</option><option value="fourths">fourths</option><option value="seconds">seconds</option></select></label>
            <label>size <select id="chord-size"><option>3</option><option selected>4</option><option>5</option></select></label>
          </div>
          <table id="chords" class="grid-table" data-primary><thead><tr><th>deg</th><th>chord</th><th>numbers</th><th>from root</th><th></th></tr></thead><tbody></tbody></table>
          <h3 class="advanced">Modes on this root</h3>
          <table id="modes" class="grid-table advanced"><thead><tr><th>deg</th><th>mode</th><th>root</th><th>parent</th></tr></thead><tbody></tbody></table>
          <h3>Progressions</h3>
          <div id="progressions" class="chips"></div>
        </section>

        <section class="panel inspector-panel advanced">
          <h2>Inspector <span id="inspect-title" class="muted small"></span></h2>
          <div id="inspector" class="results"><p class="muted small">Select a chord in the table to see its voicings.</p></div>
          <h3>Voice leading</h3>
          <div id="voiceleading" class="results"></div>
        </section>

        <section class="panel progression-panel">
          <h2>Progression <span id="prog-count" class="muted"></span></h2>
          <div id="moods" class="chips mood-chips"></div>
          <div id="progression" class="chips" data-primary></div>
          <div id="borrow" class="chips borrow advanced"></div>
          <h3>Tracks</h3>
          <div id="tracks" class="tracks advanced"></div>
          <h3 class="advanced">Euclidean rhythm</h3>
          <div class="row advanced">
            <label class="ctl">steps <input id="eu-steps" type="number" min="1" max="32" value="16" style="width:4.2em"></label>
            <label class="ctl">pulses <input id="eu-pulses" type="number" min="1" max="32" value="5" style="width:4.2em"></label>
            <select id="eu-clave" aria-label="Clave pattern"></select>
            <label class="ctl">keep <input id="eu-prob" type="range" min="0" max="100" value="60"></label>
            <button id="eu-pass" type="button">next pass</button>
            <button id="eu-play" type="button">▶ play</button>
            <span id="eu-even" class="muted small"></span>
          </div>
          <div id="eu-grid" class="grid16"></div>
          <div class="row">
            <button id="eu-hooks" type="button">make hooks on this groove</button>
            <span class="muted small">one note per onset, none on a rest</span>
          </div>
          <div id="eu-hooks-out" class="results"></div>
          <h3>Mixer</h3>
          <div class="mixer advanced">
            <label class="ctl">chords <input id="mix-chords" type="range" min="0" max="100" value="100"></label>
            <label class="ctl">bass <input id="mix-bass" type="range" min="0" max="100" value="100"></label>
            <label class="ctl">drums <input id="mix-drums" type="range" min="0" max="100" value="100"></label>
            <label class="ctl">melody <input id="mix-melody" type="range" min="0" max="100" value="100"></label>
          </div>
          <div class="row">
            <label class="ctl"><input id="bass" type="checkbox"> bass</label>
            <button id="record" type="button" class="rec">● record melody</button>
            <button id="clear-melody" type="button">clear melody</button>
            <span id="melody-count" class="muted small"></span>
            <button id="wm-go" type="button">Write melody</button>
            <label class="ctl">bars <select id="wm-bars"><option>2</option><option selected>4</option><option>8</option></select></label>
            <label class="ctl">notes/bar <select id="wm-density"><option>2</option><option selected>4</option><option>8</option></select></label>
            <label class="ctl">safe <input id="wm-bold" type="range" min="0" max="100" value="30"> bold</label>
            <span id="wm-out" class="muted small"></span>
            <button id="surprise" type="button">Surprise me</button>
            <button id="clear-prog" type="button">Clear</button>
            <button id="export-prog" type="button" data-primary>Export MIDI</button>
          </div>
        </section>
      </div>
    </section>

    <section class="screen" data-screen="identify">
      <header class="screen-head">
        <h1>Identify</h1>
        <p class="hint">Name a chord from its notes, or find the key of a progression. Pick notes on the Compose screen, or type numbers or chord symbols here.</p>
      </header>
      <section class="panel">
        <div class="row">
          <input id="chord-input" type="text" placeholder="1,5,8,12 or C, Am, F, G">
          <button id="chord-go" type="button">Identify</button>
        </div>
        <div id="chord-scales" class="results"></div>
      </section>
      <section class="panel">
        <h2>Key explorer <span id="explorer-key" class="muted"></span></h2>
        <div class="row">
          <label>key type <select id="key-type">
            <option value="major">major</option>
            <option value="naturalMinor">natural minor</option>
            <option value="harmonicMinor">harmonic minor</option>
            <option value="melodicMinor">melodic minor</option>
          </select></label>
          <span class="muted small">secondary dominants, their ii and substitutes; the scale each chord takes</span>
        </div>
        <div id="explorer-secondary" class="results"></div>
        <h3>Chord scales</h3>
        <div id="explorer-scales" class="results"></div>
      </section>
      <section class="panel">
        <h2>Scale families</h2>
        <div class="row">
          <label>fits <input id="family-fit" type="text" placeholder="1 5 8 12" style="width:9em"></label>
          <button id="family-clear" type="button">clear</button>
          <span class="muted small">every mode of every family, side by side; filter by the notes of a chord</span>
        </div>
        <div id="families" class="families"></div>
      </section>
    </section>

    <section class="screen" data-screen="hook">
      <header class="screen-head">
        <h1>Hook</h1>
        <p class="hint">A lyric line becomes a rhythm; the key turns degrees into numbers. Four takes, one click to keep.</p>
      </header>
      <section class="panel">
        <div class="row">
          <input id="lyric" type="text" placeholder="a lyric line — its syllables drive the rhythm">
          <label class="ctl">bars <input id="hook-bars" type="number" min="1" max="8" value="2"></label>
          <button id="hook-go" type="button">Generate</button>
        </div>
        <div class="row">
          <label class="ctl">harmony <select id="harmony-kind">
            <option value="stacked">chord per note</option>
            <option value="third">third above</option>
            <option value="sixth">sixth above</option>
            <option value="tenth">tenth above</option>
          </select></label>
        </div>
        <div id="hooks" class="results"></div>
        <div id="harmony" class="results"></div>
        <div class="row" id="motif-row">
          <span class="muted small">develop the last take:</span>
          <button type="button" data-motif="repeat">repeat</button>
          <button type="button" data-motif="transpose">transpose</button>
          <button type="button" data-motif="invert">invert</button>
          <button type="button" data-motif="retrograde">retrograde</button>
          <button type="button" data-motif="sequence">sequence</button>
          <button type="button" data-motif="markov">markov</button>
        </div>
      </section>
    </section>

    <section class="screen" data-screen="chart">
      <header class="screen-head">
        <h1>Chart</h1>
        <p class="hint">Paste a chart — <code>[A] | Fmaj7 Dm7 | Gm7 C7 |</code> — and play it. <code>%</code> repeats the bar before.</p>
      </header>
      <section class="panel">
        <textarea id="chart-input" rows="8" spellcheck="false">[A] | Fmaj7 Dm7 | Gm7 C7 | Am7 D7 | Gm7 C7 |
[B] | Bbmaj7 | Abm7 Db7 | Gbmaj7 | Em7 A7 |
[A] | Fmaj7 Dm7 | Gm7 C7 | Fmaj7 | Fmaj7 |</textarea>
        <div class="row">
          <button id="chart-go" type="button">Read chart</button>
          <button id="chart-play" type="button">Play the song</button>
          <button id="chart-reharm" type="button">Reharmonize</button>
          <button id="chart-analyze" type="button">Analyze</button>
          <button id="chart-roadmap-go" type="button">Roadmap</button>
          <span id="chart-count" class="muted small"></span>
        </div>
        <div id="chart-roadmap" class="roadmap"></div>
        <h3>Alternatives per bar</h3>
        <div id="chart-reharmony" class="results"><p class="muted small">Read a chart, then press Reharmonize.</p></div>
        <h3>Analysis</h3>
        <div id="chart-analysis" class="results"><p class="muted small">Every symbol: notes, family, complexity, numeral in the key.</p></div>
        <h3>Roadmap</h3>
        <div id="chart-roadmap-view" class="results"><p class="muted small">Key areas over time, the pivots between them, the numerals in each key, the named progressions.</p></div>
        <h3>Note pattern</h3>
        <div class="row">
          <label class="ctl">order <select id="np-order"><option value="up">up</option><option value="down">down</option><option value="updown">up then down</option></select></label>
          <label class="ctl">cell <input id="np-cell" type="text" value="0 2 1" style="width:6em"></label>
          <label class="ctl">octave <select id="np-oct"><option value="-1">−1</option><option value="0" selected>0</option><option value="1">+1</option></select></label>
          <button id="np-go" type="button">▶ play the pattern</button>
        </div>
        <div id="np-out" class="results"><p class="muted small">Read a chart, then play a line through it.</p></div>
      </section>
    </section>

    <section class="screen" data-screen="pack">
      <header class="screen-head">
        <h1>Pack</h1>
        <p class="hint">The Unison MIDI Chord Pack, indexed by shape: search by numbers or by name, hear it, add it.</p>
      </header>
      <section class="panel">
        <div class="row">
          <input id="pack-search" type="search" placeholder="numbers (1,5,8,12) or a name (Bb7)">
          <button id="pack-go" type="button">Find</button>
        </div>
        <p id="pack-status" class="muted"></p>
        <div id="pack-results" class="results"></div>
      </section>
    </section>
  </main>
</div>

<footer class="transport">
  <button id="play-prog" type="button" class="primary" data-primary>Play</button>
  <button id="stop-prog" type="button" data-primary>Stop</button>
  <label class="ctl">style <select id="style"></select></label>
  <label class="ctl"><input id="loop" type="checkbox"> loop</label>
  <label class="ctl adv"><input id="walking" type="checkbox"> walking bass</label>
  <button id="transport-more" type="button" aria-expanded="false">More</button>
  <label class="ctl"><input id="metronome" type="checkbox"> metronome</label>
  <label class="ctl">BPM <input id="bpm" type="number" min="40" max="200" step="1" value="100"></label>
  <button id="tap" type="button" title="tap four times">tap</button>
  <label class="ctl adv">signature <select id="signature"><option>4/4</option><option>3/4</option><option>6/8</option></select></label>
  <label class="ctl adv"><input id="countin" type="checkbox" checked> count-in</label>
  <label class="ctl adv"><input id="loop-range" type="checkbox"> bars
    <input id="loop-from" type="number" min="1" value="1" style="width:3.2em">–<input id="loop-to" type="number" min="1" value="4" style="width:3.2em">
  </label>
  <label class="ctl adv">tempo <input id="tempo" type="range" min="50" max="150" step="5" value="100"><span id="tempo-value">100%</span></label>
  <label class="ctl adv">transpose <select id="transpose"><option value="-6">−6</option><option value="-5">−5</option><option value="-4">−4</option><option value="-3">−3</option><option value="-2">−2</option><option value="-1">−1</option><option value="0" selected>0</option><option value="1">+1</option><option value="2">+2</option><option value="3">+3</option><option value="4">+4</option><option value="5">+5</option><option value="6">+6</option></select></label>
</footer>
<script type="module" src="${b}${PAGE}/app.js"></script>
</body>
</html>`
}

const asset = (file: string) => readFile(new URL(file, here), 'utf8')

export function apply(ctx: Context): void {
  const composer = new Composer(ctx)
  const app = new Acryl()
    // The composer is the first screen: mounting `/` shadows the template's starter page, while the template's other
    // routes (`/health`, `/settings`, `/appearance.js` and the agent's `POST /ask`) stay where they are.
    .get('/', (c) => c.html(shell(baseOf(new URL(c.req.url).pathname)), 200, { 'cache-control': 'no-store' }))
    .get(PAGE, (c) => c.html(shell(baseOf(new URL(c.req.url).pathname)), 200, { 'cache-control': 'no-store' }))
    // Any MIDI file, read in numbers: the page posts the bytes and gets the notes back.
    .post(`${PAGE}/midi`, async (c) => {
      const length = Number(c.req.header('content-length') ?? '0')
      if (length > 4_000_000) return c.json({ error: 'that file is larger than 4 MB' }, 413)
      const bytes = await c.req.arrayBuffer().catch(() => null)
      if (bytes === null || bytes.byteLength === 0) return c.json({ error: 'send a .mid file' }, 400)
      if (bytes.byteLength > 4_000_000) return c.json({ error: 'that file is larger than 4 MB' }, 413)
      try {
        const midi = new Midi(Buffer.from(bytes))
        const notes = midi.tracks
          .flatMap((track) => track.notes.map((note) => ({ midi: note.midi, time: note.time, duration: note.duration })))
          .sort((a, b) => a.time - b.time || a.midi - b.midi)
        const numbers = [...new Set(notes.map((note) => (((note.midi % 12) + 12) % 12) + 1))].sort((a, b) => a - b)
        return c.json({ notes, numbers, duration: midi.duration, tracks: midi.tracks.length })
      } catch {
        return c.json({ error: 'that is not a MIDI file this app can read' }, 400)
      }
    })
    // One route for the page's own modules, whitelisted: a new module is a name in the list, not another route to forget.
    .get('/piano/:file', async (c) => {
      const file = c.req.param('file') ?? ''
      if (!/^[A-G][s]?[0-9]\.mp3$/.test(file)) return c.json({ error: 'no such sample' }, 404)
      return c.body((await readFile(new URL(`piano/${file}`, assetsDir))) as never, 200, {
        'content-type': 'audio/mpeg',
        'cache-control': 'public, max-age=604800',
      })
    })
    .get('/logo.png', async (c) => c.body((await readFile(new URL('logo.png', assetsDir))) as never, 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' }))
    .get('/logo.svg', async (c) => c.body((await readFile(new URL('logo.svg', assetsDir))) as never, 200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' }))
    .get('/docs', async (c) => {
      const html = await readFile(new URL('index.html', docsDir), 'utf8')
      const path = new URL(c.req.url).pathname
      const prefix = path.endsWith('/docs') ? path.slice(0, -'/docs'.length) : ''
      // The page is served without a trailing slash, so its relative images need a base to resolve against.
      return c.html(html.replace('<head>', `<head><base href="${prefix}/docs/">`), 200, { 'cache-control': 'no-store' })
    })
    .get('/docs/:file', async (c) => {
      const file = c.req.param('file') ?? ''
      if (!/^[\w.-]+$/.test(file)) return c.json({ error: 'no such file' }, 404)
      const type = file.endsWith('.png') ? 'image/png' : file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'text/html'
      return c.body((await readFile(new URL(file, docsDir))) as never, 200, { 'content-type': type, 'cache-control': 'no-store' })
    })
    .get(`${PAGE}/:file`, async (c) => {
      const file = c.req.param('file') ?? ''
      const allowed = new Set(['app.js', 'app.css', 'roll.js', 'moods.js', 'arrange.js', 'patterns.js', 'hooks.js', 'piano.js', 'session.js', 'voicings.js', 'reharmonize.js', 'harmonize.js', 'tour.js', 'tracks.js', 'instruments.js', 'walking.js', 'rhythm.js', 'explorer.js', 'roadmap.js', 'notePatterns.js', 'melody.js', 'motif.js', 'probabilistic.js', 'markov.js', 'document.js', 'commands.js'])
      if (!allowed.has(file)) return c.json({ error: 'no such file' }, 404)
      const type = file.endsWith('.css') ? 'text/css' : 'text/javascript'
      return c.body(await asset(file), 200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' })
    })
  ctx.router.route('/', app)

}
