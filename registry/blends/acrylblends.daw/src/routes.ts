import type { Context } from '@deepseek-ai/cordis'
import type {} from '../plugins/extensions/index.ts'
import { Acryl } from '../plugins/router/src/index.ts'

export const APP_NAME = 'acryldaw'

/** The only place the app's mount prefix is named: the root on its own server (`npm start`), `/app` when the ACRYL frame hosts it (`npm run dev`). */
export const FRAME_MOUNT_PREFIX = '/app'

/**
 * The app's own routes: `GET /health`, `/settings` (the appearance) and `/appearance.js`. The studio's pages are the
 * daw row's; the agent's chat and its tools belong to the ACRYL frame, not to this row.
 */
/**
 * The app's look: the person's choice from /settings (kept in this browser), as `GET /appearance.js`. One script tag in a page's head (`<script src="/appearance.js"></script>`) applies it
 * before the page paints, again whenever another window of the app changes it (the `storage` event), and defines the colours as custom properties for the page to use:
 * `--bg`, `--fg`, `--muted`, `--surface`, `--border`, `--accent` (`html[data-theme=dark|light]` is set when the person chose one, and the system's choice decides otherwise). A page the agent builds
 * carries the tag and colours itself with `var(--bg)` and the rest, and so follows Dark and Light.
 */
const APPEARANCE_JS = `(function () {
  var root = document.documentElement
  function apply() {
    var saved
    try { saved = localStorage.getItem('theme') } catch (e) { /* storage blocked: follow the system */ }
    if (saved === 'dark' || saved === 'light') root.dataset.theme = saved
    else delete root.dataset.theme
  }
  apply()
  addEventListener('storage', function (event) { if (event.key === null || event.key === 'theme') apply() })
  var light = '--bg:#ffffff;--fg:#111827;--muted:#6b7280;--surface:#f3f4f6;--border:#d1d5db;--accent:#2563eb'
  var dark = '--bg:#111827;--fg:#f9fafb;--muted:#9ca3af;--surface:#1f2937;--border:#374151;--accent:#60a5fa'
  var style = document.createElement('style')
  style.id = 'appearance'
  style.textContent = ':root{color-scheme:light dark;' + light + '}'
    + '@media (prefers-color-scheme:dark){html:not([data-theme]){' + dark + '}}'
    + 'html[data-theme=dark]{color-scheme:dark;' + dark + '}'
    + 'html[data-theme=light]{color-scheme:light;' + light + '}'
    + 'html{background:var(--bg);color:var(--fg)}'
  ;(document.head || root).appendChild(style)
})()
`
/** The home and settings pages' own layout; their colours come from /appearance.js. */
const APPEARANCE_STYLE =
  '<style>body{font:16px system-ui,sans-serif;margin:2rem auto;max-width:42rem;padding:0 1rem}a{color:inherit}</style>'
const appearanceScript = (prefix: string) => `<script src="${prefix}/appearance.js"></script>`

/** `/settings`: the one setting the template has, the appearance. The desktop app's Settings menu item opens this page. */
const settingsPage = (prefix: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Settings - ${APP_NAME}</title>${APPEARANCE_STYLE}${appearanceScript(prefix)}</head><body><h1>Settings</h1><p><label for="theme">Appearance</label> <select id="theme" name="theme"><option value="system">Match the system</option><option value="light">Light</option><option value="dark">Dark</option></select></p><p id="saved" role="status"></p><p><a href="${prefix}/">Back to ${APP_NAME}</a></p><script>(function(){var select=document.getElementById('theme'),saved=document.getElementById('saved');try{select.value=localStorage.getItem('theme')||'system'}catch(e){}select.addEventListener('change',function(){var value=select.value;try{if(value==='system'){localStorage.removeItem('theme');delete document.documentElement.dataset.theme}else{localStorage.setItem('theme',value);document.documentElement.dataset.theme=value}saved.textContent='Saved: '+select.options[select.selectedIndex].text}catch(e){saved.textContent='This browser would not keep the setting.'}})})()</script></body></html>`

/**
 * The app's own pages and routes, mountable at any prefix: the standalone server mounts it at the root, the frame row at {@link FRAME_MOUNT_PREFIX}.
 * Every absolute URL a page writes is derived from the prefix it is mounted at. The home page shows the widgets of the app's plugins (`ctx.home`), read
 * at each request through `home()`, so a plugin pulled, switched off or removed shows at the next load; without a home service the page has none.
 */
export function makeApp(prefix = ''): Acryl {
  // No app-wide body limit here: mounted at the root, a `use(limit)` would run for every request on the router,
  // including the studio's uploads (gigabytes of reference audio), which are limits for the engine to apply.
  return (
    new Acryl()
      .get('/health', (c) => c.json({ ok: true }))
      .get('/settings', (c) => c.html(settingsPage(prefix)))
      .get('/appearance.js', (c) =>
        c.body(APPEARANCE_JS, 200, {
          'content-type': 'text/javascript; charset=utf-8',
          'cache-control': 'no-cache',
        }),
      )
  )
}

/** The app's own routes: an `App` mounted on the router at `options.prefix` (empty or absent: the root). */
export const routes = {
  name: 'routes',
  inject: ['router'],
  apply(ctx: Context, options: { readonly prefix?: string } = {}) {
    const prefix = options.prefix ?? ''
    // The studio's pages are served by the daw row at the same prefix; this row adds the small pages of its own.
    ctx.router.route(prefix === '' ? '/' : prefix, makeApp(prefix))
  },
}
