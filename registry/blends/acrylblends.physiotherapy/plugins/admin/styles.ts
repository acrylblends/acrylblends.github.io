/** The practice admin's stylesheet: sidebar and top bar, cards, tables, forms, schedule grid; light and dark. */
export const ADMIN_CSS = `
:root{
  color-scheme: light dark;
  --bg: light-dark(#f4f2ec, #0c1918);
  --surface: light-dark(#ffffff, #132725);
  --surface-2: light-dark(#f7f4ee, #172d2b);
  --text: light-dark(#142322, #edf4f1);
  --muted: light-dark(#586966, #a7bbb6);
  --border: light-dark(#e0dace, #27423e);
  --primary: light-dark(#0e5a51, #6cc9b7);
  --primary-ink: light-dark(#ffffff, #06201c);
  --primary-soft: light-dark(#e3f0ed, #173a35);
  --amber: light-dark(#8a5300, #f0bd6c);
  --amber-soft: light-dark(#fdf1dc, #3a2c12);
  --danger: light-dark(#9b2c2c, #ff9d94);
  --danger-soft: light-dark(#fbeceb, #3a1f1d);
  --ok: light-dark(#1c6b45, #7fd3a8);
  --ok-soft: light-dark(#e6f4ec, #153326);
  --info: light-dark(#1f4f8a, #93c5fd);
  --info-soft: light-dark(#e8f0fb, #172a44);
  --ring: light-dark(#0e5a51, #6cc9b7);
  --shadow: light-dark(0 8px 24px rgba(20,35,34,.08), 0 8px 24px rgba(0,0,0,.35));
  --radius: 16px;
  --radius-sm: 11px;
  --font: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-display: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Times New Roman", serif;
}
:root[data-theme="light"]{ color-scheme: light; }
:root[data-theme="dark"]{ color-scheme: dark; }
*,*::before,*::after{ box-sizing: border-box; }
body{ margin:0; font-family: var(--font); font-size:.96rem; line-height:1.55; color: var(--text); background: var(--bg); -webkit-font-smoothing: antialiased; }
a{ color: var(--primary); text-underline-offset: 3px; }
:focus-visible{ outline: 3px solid var(--ring); outline-offset: 2px; border-radius: 6px; }
h1,h2,h3{ font-family: var(--font-display); font-weight: 600; line-height: 1.15; margin: 0 0 .4em; }
h1{ font-size: clamp(1.6rem, 3vw, 2.1rem); }
h2{ font-size: 1.3rem; }
h3{ font-size: 1.08rem; }
p{ margin: 0 0 .8em; }
code{ font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:.9em; }

.ad-shell{ display:grid; grid-template-columns: 236px minmax(0, 1fr); min-height: 100vh; background: linear-gradient(to right, #0d2e2b 236px, transparent 236px); }
.ad-side{ background: #0d2e2b; color: #d9e8e4; padding: 1.2rem .9rem; display:flex; flex-direction:column; gap: 1.2rem; position: sticky; top:0; height: 100vh; }
.ad-side a{ color:#d9e8e4; text-decoration:none; }
.ad-brand{ display:flex; align-items:center; gap:.6rem; font-family: var(--font-display); font-size:1.05rem; font-weight:600; color:#fff; padding:.2rem .4rem; }
.ad-brand svg{ width:32px; height:32px; flex:none; }
.ad-brand small{ display:block; font-family: var(--font); font-size:.66rem; letter-spacing:.09em; text-transform:uppercase; color:#93b3ad; font-weight:600; white-space:nowrap; }
.ad-nav{ display:flex; flex-direction:column; gap:.2rem; }
.ad-nav a{ padding:.55rem .75rem; border-radius: 10px; font-weight:500; display:flex; align-items:center; gap:.55rem; }
.ad-nav a:hover{ background: rgba(255,255,255,.08); }
.ad-nav a[aria-current="page"]{ background: rgba(255,255,255,.14); color:#fff; font-weight:600; }
.ad-side-foot{ margin-top:auto; display:flex; flex-direction:column; gap:.6rem; font-size:.82rem; color:#93b3ad; padding: .4rem; }
.ad-side-foot form{ margin:0; }
.ad-side-foot button{ background: transparent; border:1px solid rgba(255,255,255,.25); color:#e6f2ef; border-radius:999px; padding:.35rem .75rem; font: inherit; cursor:pointer; }
.ad-main{ min-width:0; display:flex; flex-direction:column; }
.ad-topbar{ display:flex; align-items:center; gap:.8rem; padding:.8rem 1.4rem; border-bottom:1px solid var(--border); background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: blur(10px); position: sticky; top:0; z-index:20; }
.ad-topbar-title{ font-weight:600; }
.ad-topbar-right{ margin-left:auto; display:flex; align-items:center; gap:.5rem; font-size:.86rem; color: var(--muted); }
.ad-content{ padding: 1.4rem; width:100%; max-width: 1320px; margin-inline:auto; }
@media (max-width: 900px){
  .ad-shell{ grid-template-columns: 1fr; background: var(--bg); }
  .ad-side{ display:none; }
}
.ad-mobile-nav{ display:none; position:relative; }
.ad-mobile-nav summary{ list-style:none; cursor:pointer; padding:.4rem .7rem; border:1px solid var(--border); border-radius:999px; font-weight:600; }
.ad-mobile-nav summary::-webkit-details-marker{ display:none; }
.ad-mobile-nav nav{ position:absolute; left:0; top: calc(100% + .4rem); z-index: 30; min-width: 220px; background: var(--surface); border:1px solid var(--border); border-radius: var(--radius-sm); box-shadow: var(--shadow); padding:.4rem; display:flex; flex-direction:column; }
.ad-mobile-nav nav a{ padding:.55rem .7rem; border-radius:8px; text-decoration:none; color: var(--text); font-weight:500; }
.ad-mobile-nav nav a[aria-current="page"]{ background: var(--primary-soft); color: var(--primary); }

/* Cards, page head */
.ad-page-head{ display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:.8rem; margin-bottom: 1.1rem; }
.ad-page-head p{ margin:0; color: var(--muted); }
.ad-card{ background: var(--surface); border:1px solid var(--border); border-radius: var(--radius); padding: 1.1rem 1.2rem; margin-bottom: 1rem; }
.ad-card h2{ margin-bottom:.6rem; }
.ad-card-tight{ padding: .8rem 1rem; }
.ad-grid{ display:grid; gap: 1rem; }
.ad-grid-2{ grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); }
.ad-grid-3{ grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); }
.ad-grid-4{ grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); }

/* Buttons */
.ad-btn{ display:inline-flex; align-items:center; justify-content:center; gap:.4rem; font: inherit; font-weight:600; font-size:.9rem; line-height:1.2; padding:.55rem .95rem; border-radius:999px; border:1px solid transparent; cursor:pointer; text-decoration:none; }
.ad-btn-primary{ background: var(--primary); color: var(--primary-ink); }
.ad-btn-outline{ background: var(--surface); border-color: var(--border); color: var(--text); }
.ad-btn-outline:hover{ background: var(--surface-2); }
.ad-btn-danger{ background: var(--danger); color:#fff; }
@media (prefers-color-scheme: dark){ .ad-btn-danger{ color:#2a0c0a; } }
.ad-btn-sm{ padding:.35rem .7rem; font-size:.82rem; }
.ad-btn-block{ width:100%; }

/* Notices */
.ad-notice{ border-radius: var(--radius-sm); padding:.7rem .95rem; margin-bottom: 1rem; border:1px solid transparent; }
.ad-notice-ok{ background: var(--ok-soft); color: var(--ok); border-color: color-mix(in srgb, var(--ok) 30%, transparent); }
.ad-notice-error{ background: var(--danger-soft); color: var(--danger); border-color: color-mix(in srgb, var(--danger) 30%, transparent); }
.ad-notice-warn{ background: var(--amber-soft); color: var(--amber); border-color: color-mix(in srgb, var(--amber) 30%, transparent); }
.ad-notice-info{ background: var(--info-soft); color: var(--info); border-color: color-mix(in srgb, var(--info) 30%, transparent); }

/* Badges */
.ad-badge{ display:inline-flex; align-items:center; gap:.3rem; font-size:.74rem; font-weight:700; letter-spacing:.02em; padding:.2rem .55rem; border-radius:999px; white-space:nowrap; background: var(--surface-2); color: var(--muted); border:1px solid var(--border); }
.ad-badge-requested{ background: var(--amber-soft); color: var(--amber); border-color: transparent; }
.ad-badge-confirmed{ background: var(--primary-soft); color: var(--primary); border-color: transparent; }
.ad-badge-cancelled,.ad-badge-expired,.ad-badge-no_show{ background: var(--danger-soft); color: var(--danger); border-color: transparent; }
.ad-badge-completed{ background: var(--ok-soft); color: var(--ok); border-color: transparent; }

/* Tables */
.ad-table-wrap{ overflow-x:auto; border:1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
.ad-table{ width:100%; border-collapse: collapse; font-size:.9rem; }
.ad-table th, .ad-table td{ text-align:left; padding:.65rem .8rem; border-bottom:1px solid var(--border); vertical-align: top; }
.ad-table th{ font-size:.74rem; letter-spacing:.06em; text-transform:uppercase; color: var(--muted); background: var(--surface-2); position: sticky; top:0; }
.ad-table tr:last-child td{ border-bottom:0; }
.ad-table small{ color: var(--muted); display:block; }
.ad-empty{ text-align:center; padding: 2rem 1rem; color: var(--muted); }

/* Forms */
.ad-field{ margin-bottom: .85rem; }
.ad-field label{ display:block; font-weight:600; font-size:.86rem; margin-bottom:.25rem; }
.ad-field .ad-hint{ display:block; color: var(--muted); font-size:.8rem; margin-top:.2rem; }
input[type="text"], input[type="email"], input[type="tel"], input[type="date"], input[type="time"], input[type="number"], input[type="url"], input[type="password"], select, textarea{
  width:100%; font: inherit; color: var(--text); background: var(--surface); border:1px solid var(--border); border-radius: 10px; padding:.5rem .65rem; min-height: 40px;
}
textarea{ min-height: 80px; resize: vertical; }
input:focus-visible, select:focus-visible, textarea:focus-visible{ border-color: var(--primary); }
.ad-inline-form{ display:inline; margin:0; }
.ad-form-row{ display:flex; flex-wrap:wrap; gap:.7rem; align-items:flex-end; }
.ad-form-row .ad-field{ margin-bottom:0; flex: 1 1 150px; }
.ad-actions{ display:flex; flex-wrap:wrap; gap:.5rem; align-items:center; }
.ad-radio-row{ display:flex; flex-wrap:wrap; gap:.5rem; }
.ad-radio{ display:inline-flex; align-items:center; gap:.4rem; padding:.4rem .75rem; border:1px solid var(--border); border-radius:999px; background: var(--surface); cursor:pointer; font-weight:500; font-size:.88rem; }
.ad-radio:has(input:checked){ border-color: var(--primary); background: var(--primary-soft); }
.ad-check{ display:flex; gap:.5rem; align-items:flex-start; font-weight:400; }

/* Filters and tabs */
.ad-toolbar{ display:flex; flex-wrap:wrap; gap:.6rem; align-items:center; margin-bottom: 1rem; }
.ad-tabs{ display:inline-flex; gap:.2rem; background: var(--surface-2); border:1px solid var(--border); border-radius:999px; padding:.2rem; }
.ad-tabs a{ padding:.35rem .8rem; border-radius:999px; font-size:.85rem; font-weight:600; text-decoration:none; color: var(--muted); }
.ad-tabs a[aria-current="page"]{ background: var(--surface); color: var(--text); box-shadow: 0 1px 2px rgba(0,0,0,.08); }
.ad-date-nav{ display:flex; gap:.35rem; align-items:center; }
.ad-date-nav a{ display:inline-flex; align-items:center; justify-content:center; min-width:34px; height:34px; padding:0 .6rem; border-radius:999px; border:1px solid var(--border); background: var(--surface); color: var(--text); text-decoration:none; font-weight:600; font-size:.85rem; }
.ad-date-nav input[type="date"]{ min-height:34px; padding:.25rem .5rem; width:auto; }
.ad-date-label{ font-weight:600; min-width: 210px; }

/* Day schedule */
.ad-sched{ display:grid; gap:.6rem; overflow-x:auto; padding-bottom:.4rem; }
.ad-sched-cols{ display:grid; gap:.5rem; min-width: 720px; }
.ad-sched-head{ display:grid; gap:.5rem; margin-bottom:.3rem; }
.ad-sched-head .ad-sched-col-title{ font-weight:600; font-size:.88rem; padding:.4rem .5rem; background: var(--surface-2); border:1px solid var(--border); border-radius:10px 10px 0 0; position: sticky; top: 0; z-index: 2; }
.ad-sched-body{ display:grid; gap:.5rem; }
.ad-sched-time{ position:relative; border:1px solid var(--border); border-radius:10px; background: var(--surface); }
.ad-sched-time .ad-hour{ position:absolute; left:.4rem; transform: translateY(-50%); font-size:.72rem; color: var(--muted); white-space:nowrap; }
.ad-sched-col{ position:relative; border:1px solid var(--border); border-radius:10px; background: var(--surface); background-image: repeating-linear-gradient(to bottom, transparent 0, transparent calc(60px - 1px), color-mix(in srgb, var(--border) 60%, transparent) calc(60px - 1px), color-mix(in srgb, var(--border) 60%, transparent) 60px); }
.ad-appt{ position:absolute; left:3px; right:3px; border-radius:8px; padding:.25rem .4rem; font-size:.76rem; line-height:1.25; text-decoration:none; color: var(--text); background: var(--primary-soft); border-left:3px solid var(--primary); overflow:hidden; display:block; }
.ad-appt:hover{ filter: brightness(.97); box-shadow: var(--shadow); z-index: 3; }
.ad-appt strong{ display:block; font-size:.78rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.ad-appt-short{ display:flex; align-items:center; padding:0 .4rem; line-height:1; overflow:visible; }
.ad-appt-short .ad-appt-line{ display:block; width:100%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:.72rem; }
.ad-appt-short .ad-appt-line strong{ display:inline; font-size:inherit; margin-right:.15rem; }
.ad-appt-short .ad-appt-tip{ display:none; position:absolute; left:0; top:calc(100% + 4px); z-index:30; background: var(--text); color: var(--bg); padding:.3rem .55rem; border-radius:8px; font-size:.74rem; white-space:nowrap; box-shadow:var(--shadow); pointer-events:none; font-weight:500; }
.ad-appt-short:hover, .ad-appt-short:focus-visible{ z-index:10; }
.ad-appt-short:hover .ad-appt-tip, .ad-appt-short:focus-visible .ad-appt-tip{ display:block; }
.ad-appt small{ display:block; color: var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.ad-appt-requested{ background: var(--amber-soft); border-left-color: var(--amber); }
.ad-appt-cancelled,.ad-appt-expired,.ad-appt-no_show{ background: var(--surface-2); border-left-color: var(--muted); opacity:.75; }
.ad-appt-completed{ background: var(--ok-soft); border-left-color: var(--ok); }
.ad-sched-block{ position:absolute; left:3px; right:3px; border-radius:6px; background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--muted) 16%, transparent) 0 6px, transparent 6px 12px); border:1px dashed var(--border); font-size:.68rem; color: var(--muted); padding:.1rem .35rem; overflow:hidden; pointer-events:none; }
.ad-sched-break{ position:absolute; left:0; right:0; background: color-mix(in srgb, var(--muted) 8%, transparent); pointer-events:none; }
.ad-legend{ display:flex; flex-wrap:wrap; gap:.8rem; font-size:.8rem; color: var(--muted); margin-top:.5rem; }
.ad-legend span{ display:inline-flex; align-items:center; gap:.35rem; }
.ad-dot{ width:10px; height:10px; border-radius:3px; display:inline-block; background: var(--primary); }
.ad-dot.amber{ background: var(--amber); }
.ad-dot.muted{ background: var(--muted); }

/* Week view */
.ad-week{ display:grid; gap:.5rem; grid-template-columns: repeat(7, minmax(150px, 1fr)); overflow-x:auto; }
.ad-week-day{ background: var(--surface); border:1px solid var(--border); border-radius: var(--radius-sm); padding:.5rem; min-height: 170px; }
.ad-week-day h3{ font-family: var(--font); font-size:.8rem; text-transform:uppercase; letter-spacing:.05em; color: var(--muted); margin-bottom:.4rem; display:flex; justify-content:space-between; gap:.4rem; }
.ad-week-day h3 a{ color: var(--text); text-decoration:none; }
.ad-week-item{ display:block; text-decoration:none; color: var(--text); background: var(--primary-soft); border-left:3px solid var(--primary); border-radius:6px; padding:.3rem .45rem; margin-bottom:.35rem; font-size:.78rem; }
.ad-week-item small{ display:block; color: var(--muted); }
.ad-week-item.requested{ background: var(--amber-soft); border-left-color: var(--amber); }
.ad-week-item.cancelled,.ad-week-item.expired,.ad-week-item.no_show{ background: var(--surface-2); border-left-color: var(--muted); opacity:.75; }
.ad-week-empty{ font-size:.78rem; color: var(--muted); }

/* Detail page */
.ad-detail-grid{ display:grid; gap:1rem; grid-template-columns: minmax(0, 1.3fr) minmax(0, .9fr); align-items:start; }
@media (max-width: 900px){ .ad-detail-grid{ grid-template-columns: 1fr; } }
.ad-dl{ display:grid; grid-template-columns: 160px 1fr; gap:.4rem .9rem; margin:0; }
.ad-dl dt{ color: var(--muted); font-size:.84rem; }
.ad-dl dd{ margin:0; font-weight:500; overflow-wrap:anywhere; }
@media (max-width: 560px){ .ad-dl{ grid-template-columns: 1fr; gap:.1rem; } .ad-dl dt{ margin-top:.5rem; } }
.ad-events{ list-style:none; margin:0; padding:0; font-size:.84rem; }
.ad-events li{ display:flex; gap:.6rem; padding:.35rem 0; border-bottom:1px dashed var(--border); }
.ad-events li:last-child{ border-bottom:0; }
.ad-events time{ color: var(--muted); white-space:nowrap; font-variant-numeric: tabular-nums; }

/* Hours editor */
.ad-week-grid{ display:grid; grid-template-columns: 120px repeat(2, minmax(0, 1fr)); gap:.5rem .8rem; align-items:center; }
.ad-week-grid .ad-day-name{ font-weight:600; }
.ad-week-grid .ad-window{ display:flex; gap:.35rem; align-items:center; }
.ad-week-grid .ad-window input{ min-width:0; }
.ad-week-grid .ad-window span{ color: var(--muted); font-size:.82rem; }
.ad-breaks{ display:grid; gap:.35rem; }
.ad-breaks .ad-window label{ font-size:.8rem; color: var(--muted); margin:0; min-width: 52px; }
.ad-breaks .ad-window input[type="text"]{ min-width: 90px; }
@media (max-width: 760px){ .ad-week-grid{ grid-template-columns: 80px 1fr; } .ad-week-grid .ad-window{ grid-column: 2; } .ad-week-grid .ad-window + .ad-window{ margin-top:.2rem; } }

/* Login and setup */
.ad-center{ min-height:100vh; display:grid; place-items:center; padding: 1.5rem; }
.ad-login-card{ width: min(430px, 100%); background: var(--surface); border:1px solid var(--border); border-radius: var(--radius); padding: 1.6rem; box-shadow: var(--shadow); }
.ad-login-card .ad-brand{ color: var(--text); }
.ad-login-card .ad-brand small{ color: var(--muted); }
.ad-login-card h1{ margin-top:1.1rem; font-size:1.55rem; }
.ad-locked{ text-align:center; padding: 3rem 1rem; }
`
