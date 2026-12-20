/** The public website's stylesheet: mobile first, light and dark from the system or the toggle, WCAG AA contrast. */
export const SITE_CSS = `
:root{
  color-scheme: light dark;
  --bg: light-dark(#fbf9f4, #0c1918);
  --bg-soft: light-dark(#f3eee4, #10211f);
  --surface: light-dark(#ffffff, #132725);
  --surface-2: light-dark(#f7f3ea, #172d2b);
  --text: light-dark(#142322, #eef5f2);
  --muted: light-dark(#546664, #a9bdb8);
  --border: light-dark(#e2dccf, #26413d);
  --primary: light-dark(#0e5a51, #6cc9b7);
  --primary-ink: light-dark(#ffffff, #06201c);
  --primary-soft: light-dark(#e3f0ed, #173a35);
  --accent: light-dark(#a85a2c, #e3a375);
  --danger: light-dark(#9b2c2c, #ff9d94);
  --danger-soft: light-dark(#fbeceb, #3a1f1d);
  --ok: light-dark(#1c6b45, #7fd3a8);
  --ok-soft: light-dark(#e6f4ec, #153326);
  --ring: light-dark(#0e5a51, #6cc9b7);
  --shadow: light-dark(0 10px 30px rgba(20,35,34,.08), 0 10px 30px rgba(0,0,0,.35));
  --radius: 18px;
  --radius-sm: 12px;
  --maxw: 1180px;
  --font-sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-display: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Times New Roman", serif;
}
:root[data-theme="light"]{ color-scheme: light; }
:root[data-theme="dark"]{ color-scheme: dark; }
*,*::before,*::after{ box-sizing: border-box; }
html{ scroll-behavior: smooth; -webkit-text-size-adjust: 100%; }
body{ margin:0; font-family: var(--font-sans); font-size: 1.0625rem; line-height: 1.65; color: var(--text); background: var(--bg); -webkit-font-smoothing: antialiased; }
img,svg,video,iframe{ max-width: 100%; }
a{ color: var(--primary); text-underline-offset: 3px; }
a:hover{ text-decoration-thickness: 2px; }
:focus-visible{ outline: 3px solid var(--ring); outline-offset: 2px; border-radius: 6px; }
h1,h2,h3,h4{ font-family: var(--font-display); font-weight: 600; line-height: 1.15; margin: 0 0 .5em; letter-spacing: -.01em; }
h1{ font-size: clamp(2.1rem, 4.6vw, 3.4rem); }
h2{ font-size: clamp(1.7rem, 3.2vw, 2.4rem); }
h3{ font-size: 1.3rem; }
p{ margin: 0 0 1em; }
.dc-wrap{ width: min(var(--maxw), 100% - 2.5rem); margin-inline: auto; }
.dc-skip{ position:absolute; left:-9999px; top:0; background: var(--primary); color: var(--primary-ink); padding:.6rem 1rem; z-index:100; border-radius:0 0 10px 0; }
.dc-skip:focus{ left:0; }
.dc-sr{ position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }

/* Header */
.dc-header{ position: sticky; top:0; z-index:40; background: color-mix(in srgb, var(--bg) 86%, transparent); backdrop-filter: blur(12px); border-bottom: 1px solid var(--border); }
.dc-header-in{ display:flex; align-items:center; gap:1rem; min-height: 70px; }
.dc-brand{ display:flex; align-items:center; gap:.65rem; text-decoration:none; color: var(--text); font-family: var(--font-display); font-size: 1.15rem; font-weight: 600; line-height:1.15; }
.dc-brand svg{ width: 38px; height: 38px; flex:none; }
.dc-brand small{ display:block; font-family: var(--font-sans); font-weight:500; font-size:.72rem; letter-spacing:.08em; text-transform:uppercase; color: var(--muted); }
.dc-nav{ margin-left:auto; display:flex; align-items:center; gap:.15rem; }
.dc-nav a{ color: var(--text); text-decoration:none; font-size:.94rem; font-weight:500; padding:.45rem .65rem; border-radius: 999px; }
.dc-nav a:hover{ background: var(--surface-2); }
.dc-nav a[aria-current="page"]{ background: var(--primary-soft); color: var(--primary); }
.dc-actions{ display:flex; align-items:center; gap:.45rem; }
.dc-icon-btn{ display:inline-flex; align-items:center; justify-content:center; min-width: 40px; height: 40px; padding: 0 .55rem; border-radius: 999px; border:1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size:.85rem; font-weight:600; cursor:pointer; text-decoration:none; }
.dc-icon-btn:hover{ background: var(--surface-2); }
.dc-menu{ display:none; position:relative; }
.dc-menu summary{ list-style:none; cursor:pointer; }
.dc-menu summary::-webkit-details-marker{ display:none; }
.dc-menu-panel{ position:absolute; right:0; top: calc(100% + .5rem); width: min(280px, calc(100vw - 2.5rem)); background: var(--surface); border:1px solid var(--border); border-radius: var(--radius-sm); box-shadow: var(--shadow); padding:.5rem; display:flex; flex-direction:column; }
.dc-menu-panel a{ padding:.65rem .8rem; border-radius:10px; text-decoration:none; color: var(--text); font-weight:500; }
.dc-menu-panel a:hover{ background: var(--surface-2); }
@media (max-width: 1040px){
  .dc-nav{ display:none; }
  .dc-menu{ display:block; }
  .dc-header .dc-cta{ display:none; }
}
@media (max-width: 560px){
  .dc-brand span{ font-size:.94rem; white-space:nowrap; }
  .dc-brand small{ font-size:.62rem; }
  .dc-header .dc-lang{ display:none; }
}

/* Buttons */
.dc-btn{ display:inline-flex; align-items:center; justify-content:center; gap:.5rem; font: inherit; font-weight:600; font-size:.98rem; line-height:1.2; padding:.8rem 1.25rem; border-radius:999px; border:1px solid transparent; cursor:pointer; text-decoration:none; transition: transform .12s ease, background-color .12s ease, border-color .12s ease; }
.dc-btn:hover{ transform: translateY(-1px); }
.dc-btn-primary{ background: var(--primary); color: var(--primary-ink); }
.dc-btn-primary:hover{ text-decoration:none; filter: brightness(1.04); }
.dc-btn-outline{ background: transparent; border-color: var(--border); color: var(--text); }
.dc-btn-outline:hover{ background: var(--surface-2); }
.dc-btn-ghost{ background: color-mix(in srgb, #0e2a27 55%, transparent); color:#fff; border-color: color-mix(in srgb, #fff 35%, transparent); }
.dc-btn-ghost:hover{ text-decoration:none; background: color-mix(in srgb, #0e2a27 75%, transparent); }
.dc-btn-sm{ padding:.5rem .85rem; font-size:.87rem; }
.dc-btn-danger{ background: var(--danger); color:#fff; }
@media (prefers-color-scheme: dark){ .dc-btn-danger{ color:#2a0c0a; } }
.dc-btn-block{ width:100%; }

/* Hero */
.dc-hero{ position: relative; overflow:hidden; color:#fff; min-height: min(88vh, 780px); display:flex; align-items:flex-end; isolation:isolate; border-radius: 0 0 clamp(20px, 4vw, 40px) clamp(20px, 4vw, 40px); background:
  radial-gradient(120% 90% at 12% 10%, #20756b 0%, transparent 55%),
  radial-gradient(100% 100% at 90% 15%, #2e8f7f 0%, transparent 50%),
  linear-gradient(155deg, #0b2b28 0%, #0f3d3a 45%, #123f3a 100%);
}
.dc-hero-media{ position:absolute; inset:0; z-index:-2; }
.dc-hero-media iframe, .dc-hero-media video{ position:absolute; inset:0; width:100%; height:100%; border:0; object-fit:cover; }
.dc-hero-media iframe{ top:50%; left:50%; width:177.78vh; height:56.25vw; min-width:100%; min-height:100%; transform: translate(-50%, -50%); }
.dc-hero-art{ position:absolute; inset:0; z-index:-1; opacity:.55; pointer-events:none; }
.dc-hero::after{ content:""; position:absolute; inset:0; z-index:-1; background: linear-gradient(180deg, rgba(6,24,22,.30) 0%, rgba(6,24,22,.42) 45%, rgba(6,24,22,.78) 100%); }
.dc-hero-in{ padding: clamp(4.5rem, 10vw, 7rem) 0 clamp(2.5rem, 5vw, 3.5rem); }
.dc-hero-kicker{ display:inline-flex; align-items:center; gap:.5rem; font-size:.85rem; letter-spacing:.06em; text-transform:uppercase; font-weight:600; background: rgba(255,255,255,.12); border:1px solid rgba(255,255,255,.22); padding:.4rem .8rem; border-radius:999px; margin-bottom:1.2rem; }
.dc-hero h1{ color:#fff; max-width: 16ch; font-size: clamp(2.5rem, 5.6vw, 4.4rem); margin-bottom:.55rem; text-shadow: 0 2px 24px rgba(0,0,0,.25); }
.dc-hero-sub{ max-width: 54ch; font-size: clamp(1.03rem, 1.4vw, 1.16rem); color: rgba(255,255,255,.92); margin-bottom: 1.6rem; }
.dc-hero-ctas{ display:flex; flex-wrap:wrap; gap:.75rem; align-items:center; }
.dc-hero-call{ display:inline-flex; align-items:center; gap:.5rem; color:#fff; font-weight:600; text-decoration:none; padding:.8rem .4rem; white-space:nowrap; }
.dc-hero-call svg{ width:20px; height:20px; flex:none; }
.dc-hero-call:hover{ text-decoration:underline; }
.dc-hero-video-btn{ position:absolute; right: clamp(1rem, 3vw, 2rem); bottom: clamp(1rem, 3vw, 2rem); z-index:2; text-align:right; }
.dc-hero-video-btn .dc-video-note{ display:block; margin-top:.4rem; font-size:.72rem; color: rgba(255,255,255,.75); max-width: 260px; }
@media (prefers-reduced-motion: reduce){
  .dc-hero-media iframe, .dc-hero-media video{ display:none; }
  html{ scroll-behavior:auto; }
  *{ transition:none !important; animation:none !important; }
}

/* Sections */
.dc-section{ padding-block: clamp(3.2rem, 7vw, 5.5rem); }
.dc-section-soft{ background: var(--bg-soft); }
.dc-section-head{ max-width: 720px; margin-bottom: clamp(1.6rem, 3vw, 2.4rem); }
.dc-kicker{ font-size:.8rem; font-weight:700; letter-spacing:.1em; text-transform:uppercase; color: var(--primary); margin-bottom:.4rem; }
.dc-lead{ font-size: 1.1rem; color: var(--muted); }
.dc-head-row{ display:flex; align-items:flex-end; justify-content:space-between; gap:1rem; flex-wrap:wrap; margin-bottom: 1.8rem; }
.dc-head-row .dc-section-head{ margin-bottom:0; }
.dc-link-more{ font-weight:600; text-decoration:none; display:inline-flex; align-items:center; gap:.35rem; }
.dc-link-more:hover{ text-decoration:underline; }

/* Cards and grids */
.dc-grid{ display:grid; gap: 1.1rem; }
.dc-grid-2{ grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); }
.dc-grid-3{ grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); }
.dc-grid-4{ grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); }
.dc-card{ background: var(--surface); border:1px solid var(--border); border-radius: var(--radius); padding: clamp(1.15rem, 2.2vw, 1.6rem); box-shadow: 0 1px 0 color-mix(in srgb, var(--border) 65%, transparent); }
.dc-card h3{ margin-bottom:.35rem; }
.dc-card p:last-child{ margin-bottom:0; }
.dc-card-muted{ color: var(--muted); }
.dc-value .dc-icon{ width:44px; height:44px; border-radius:12px; background: var(--primary-soft); color: var(--primary); display:grid; place-items:center; margin-bottom: .9rem; }
.dc-value .dc-icon svg{ width:24px; height:24px; }

/* Treatments */
.dc-treatment-list{ display:grid; gap:1rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); }
.dc-treatment{ display:flex; flex-direction:column; gap:.6rem; background: var(--surface); border:1px solid var(--border); border-radius: var(--radius); padding: 1.35rem; color: var(--text); text-decoration:none; }
a.dc-treatment:hover{ border-color: var(--primary); box-shadow: var(--shadow); }
.dc-treatment h3{ margin:0; }
.dc-treatment .dc-meta{ display:flex; flex-wrap:wrap; gap:.4rem; margin-top:auto; padding-top:.4rem; }
.dc-chip{ display:inline-flex; align-items:center; gap:.3rem; font-size:.78rem; font-weight:600; padding:.28rem .6rem; border-radius:999px; background: var(--surface-2); color: var(--muted); border:1px solid var(--border); }
.dc-chip-primary{ background: var(--primary-soft); color: var(--primary); border-color: transparent; }
.dc-chip-danger{ background: var(--danger-soft); color: var(--danger); border-color: transparent; }

/* Team */
.dc-person{ display:flex; flex-direction:column; gap:.35rem; }
.dc-avatar{ width:64px; height:64px; border-radius:50%; display:grid; place-items:center; font-family: var(--font-display); font-size:1.45rem; font-weight:600; color:#fff; margin-bottom:.7rem; background: linear-gradient(140deg, #1d6f65, #2b8a7a); }
.dc-person .dc-role{ font-weight:600; color: var(--primary); font-size:.92rem; }
.dc-person .dc-spec{ color: var(--muted); font-size:.9rem; }
.dc-person p{ font-size:.96rem; color: var(--muted); margin:.4rem 0 0; }

/* Hours and emergency */
.dc-two-col{ display:grid; gap:1.2rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); align-items:start; }
.dc-hours{ list-style:none; padding:0; margin:0; }
.dc-hours li{ display:flex; justify-content:space-between; gap:1rem; padding:.55rem 0; border-bottom:1px dashed var(--border); }
.dc-hours li:last-child{ border-bottom:0; }
.dc-hours .dc-day{ font-weight:600; }
.dc-hours .dc-closed{ color: var(--muted); }
.dc-emergency{ background: var(--danger-soft); border:1px solid color-mix(in srgb, var(--danger) 30%, transparent); border-radius: var(--radius); padding: clamp(1.25rem, 2.5vw, 1.8rem); }
.dc-emergency h3{ color: var(--danger); }
.dc-emergency .dc-phone{ font-size:1.35rem; font-weight:700; text-decoration:none; display:inline-flex; align-items:center; gap:.45rem; margin:.4rem 0 .8rem; }

/* Hero pills / trust */
.dc-trust{ display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); gap:1px; background: var(--border); border:1px solid var(--border); border-radius: var(--radius); overflow:hidden; }
.dc-trust > div{ background: var(--surface); padding:1.1rem 1.25rem; display:flex; gap:.85rem; align-items:flex-start; }
.dc-trust svg{ width:26px; height:26px; flex:none; color: var(--primary); margin-top:.15rem; }
.dc-trust strong{ display:block; font-size:.97rem; }
.dc-trust span{ font-size:.86rem; color: var(--muted); }

/* FAQ */
.dc-faq{ display:grid; gap:.7rem; }
.dc-faq details{ background: var(--surface); border:1px solid var(--border); border-radius: var(--radius-sm); padding: 0 1.1rem; }
.dc-faq summary{ cursor:pointer; list-style:none; padding: 1rem 0; font-weight:600; display:flex; justify-content:space-between; gap:1rem; align-items:center; }
.dc-faq summary::-webkit-details-marker{ display:none; }
.dc-faq summary::after{ content:"+"; font-size:1.3rem; color: var(--primary); line-height:1; }
.dc-faq details[open] summary::after{ content:"–"; }
.dc-faq details > div{ padding-bottom: 1rem; color: var(--muted); max-width: 72ch; }

/* CTA band */
.dc-cta-band{ background: linear-gradient(135deg, #0f3d3a, #17635a); color:#fff; border-radius: clamp(18px, 3vw, 28px); padding: clamp(1.8rem, 4vw, 3rem); display:flex; flex-wrap:wrap; gap:1.5rem; align-items:center; justify-content:space-between; }
.dc-cta-band h2{ color:#fff; margin-bottom:.3rem; }
.dc-cta-band p{ color: rgba(255,255,255,.85); margin:0; max-width: 56ch; }
.dc-cta-band .dc-btn-primary{ background:#fff; color:#0e3a35; }
.dc-cta-band .dc-actions{ display:flex; gap:.7rem; flex-wrap:wrap; }

/* Footer */
.dc-footer{ background: #0b2422; color: #d7e5e1; margin-top: clamp(2rem, 5vw, 4rem); }
.dc-footer a{ color: #eaf3f0; text-decoration:none; }
.dc-footer a:hover{ text-decoration:underline; }
.dc-footer-grid{ display:grid; gap:2rem; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); padding-block: clamp(2.5rem, 5vw, 3.5rem); }
.dc-footer h3{ color:#fff; font-family: var(--font-sans); font-size:.82rem; letter-spacing:.1em; text-transform:uppercase; margin-bottom:.9rem; }
.dc-footer ul{ list-style:none; margin:0; padding:0; display:grid; gap:.45rem; font-size:.94rem; }
.dc-footer .dc-footer-bottom{ border-top: 1px solid rgba(255,255,255,.12); padding-block: 1.2rem; font-size:.82rem; color: #9db7b1; display:flex; flex-wrap:wrap; gap:.6rem 1.5rem; justify-content:space-between; }
.dc-footer .dc-hours li{ border-color: rgba(255,255,255,.12); }
.dc-footer .dc-closed{ color:#9db7b1; }

/* Prose pages */
.dc-page-head{ padding: clamp(2.4rem, 5vw, 3.6rem) 0 1.2rem; }
.dc-page-head .dc-lead{ max-width: 62ch; }
.dc-breadcrumb{ font-size:.87rem; color: var(--muted); margin-bottom:.6rem; display:flex; gap:.4rem; flex-wrap:wrap; }
.dc-breadcrumb a{ color: var(--muted); }
.dc-prose{ max-width: 74ch; }
.dc-prose h2{ margin-top: 2.1rem; font-size: 1.55rem; }
.dc-prose h3{ margin-top: 1.5rem; }
.dc-prose ul, .dc-prose ol{ padding-left: 1.25rem; }
.dc-prose li{ margin-bottom:.4rem; }
.dc-prose dl{ display:grid; grid-template-columns: minmax(160px, 220px) 1fr; gap:.45rem 1.2rem; margin: 0 0 1.4rem; }
.dc-prose dt{ font-weight:600; }
.dc-prose dd{ margin:0; overflow-wrap:anywhere; }
@media (max-width: 600px){ .dc-prose dl{ grid-template-columns: 1fr; gap:.15rem; } .dc-prose dt{ margin-top:.7rem; } }

/* Media / map */
.dc-map{ position:relative; border-radius: var(--radius); overflow:hidden; border:1px solid var(--border); background: var(--surface); min-height: 320px; display:grid; }
.dc-map iframe{ width:100%; height: 100%; min-height: 320px; border:0; }
.dc-map-facade{ display:flex; flex-direction:column; align-items:center; justify-content:center; gap:.7rem; padding: 2rem; text-align:center; min-height: 320px; background:
  radial-gradient(circle at 30% 30%, var(--primary-soft), transparent 60%), var(--surface-2); }
.dc-map-facade p{ margin:0; color: var(--muted); font-size:.9rem; max-width: 46ch; }
.dc-map-facade svg{ width:34px; height:34px; color: var(--primary); }

/* Step list */
.dc-steps{ counter-reset: step; display:grid; gap:1rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); list-style:none; padding:0; margin:0; }
.dc-steps li{ counter-increment: step; background: var(--surface); border:1px solid var(--border); border-radius: var(--radius); padding: 1.4rem; }
.dc-steps li::before{ content: counter(step); display:grid; place-items:center; width:36px; height:36px; border-radius:50%; background: var(--primary); color: var(--primary-ink); font-weight:700; margin-bottom:.8rem; }
.dc-check-list{ list-style:none; padding:0; margin:0; display:grid; gap:.55rem; }
.dc-check-list li{ display:flex; gap:.6rem; align-items:flex-start; }
.dc-check-list li::before{ content:"✓"; color: var(--primary); font-weight:700; }

/* Cookie banner */
.dc-cookie{ position: fixed; left: 50%; bottom: 1rem; transform: translateX(-50%); z-index: 60; width: min(980px, calc(100% - 1.5rem)); background: var(--surface); color: var(--text); border:1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow); padding: 1rem 1.15rem; display:flex; flex-wrap:wrap; gap:.9rem; align-items:center; }
.dc-cookie p{ margin:0; font-size:.92rem; flex:1 1 320px; }
.dc-cookie .dc-cookie-actions{ display:flex; flex-wrap:wrap; gap:.5rem; align-items:center; }
.dc-cookie form{ margin:0; }
.dc-cookie a{ font-size:.9rem; }

/* Forms (booking, contact) */
.dc-form label, .dc-field{ display:block; font-weight:600; font-size:.93rem; margin-bottom:.35rem; }
.dc-field{ margin-bottom: 1.05rem; }
.dc-field .dc-hint{ display:block; font-weight:400; color: var(--muted); font-size:.86rem; margin-top:.25rem; }
input[type="text"], input[type="email"], input[type="tel"], input[type="date"], input[type="time"], input[type="number"], input[type="url"], input[type="password"], select, textarea{
  width:100%; font: inherit; color: var(--text); background: var(--surface); border:1px solid var(--border); border-radius: 12px; padding:.68rem .85rem; min-height: 46px;
}
textarea{ min-height: 110px; resize: vertical; }
input:focus-visible, select:focus-visible, textarea:focus-visible{ border-color: var(--primary); }
.dc-radio-row{ display:flex; flex-wrap:wrap; gap:.6rem; }
.dc-radio{ display:inline-flex; align-items:center; gap:.45rem; padding:.55rem .9rem; border:1px solid var(--border); border-radius: 999px; background: var(--surface); cursor:pointer; font-weight:500; }
.dc-radio:has(input:checked){ border-color: var(--primary); background: var(--primary-soft); }
.dc-check{ display:flex; gap:.6rem; align-items:flex-start; font-weight:400; }
.dc-check input{ margin-top:.25rem; width:18px; height:18px; accent-color: var(--primary); }
.dc-error-box{ background: var(--danger-soft); border:1px solid color-mix(in srgb, var(--danger) 35%, transparent); color: var(--danger); border-radius: var(--radius-sm); padding:.85rem 1rem; margin-bottom: 1.2rem; }
.dc-error-box ul{ margin:.3rem 0 0; padding-left:1.2rem; }
.dc-notice-ok{ background: var(--ok-soft); color: var(--ok); border-radius: var(--radius-sm); padding:.85rem 1rem; margin-bottom:1.2rem; }
.dc-notice-warn{ background: var(--danger-soft); color: var(--danger); border-radius: var(--radius-sm); padding:.85rem 1rem; margin-bottom:1.2rem; }

/* Booking flow */
.dc-booking{ display:grid; gap:1.4rem; grid-template-columns: minmax(0, 1fr); }
@media (min-width: 960px){ .dc-booking-with-aside{ grid-template-columns: minmax(0, 1.5fr) minmax(280px, .8fr); align-items:start; } }
.dc-stepper{ display:flex; gap:.4rem; flex-wrap:wrap; list-style:none; padding:0; margin:0 0 1.4rem; font-size:.85rem; }
.dc-stepper li{ padding:.35rem .75rem; border-radius:999px; border:1px solid var(--border); color: var(--muted); background: var(--surface); }
.dc-stepper li[aria-current="step"]{ background: var(--primary); color: var(--primary-ink); border-color: transparent; font-weight:600; }
.dc-choice-grid{ display:grid; gap:.8rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); }
.dc-choice{ display:flex; flex-direction:column; gap:.35rem; padding:1rem 1.1rem; border:1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface); color: var(--text); text-decoration:none; }
.dc-choice:hover{ border-color: var(--primary); }
.dc-choice strong{ font-size:1.02rem; }
.dc-choice span{ color: var(--muted); font-size:.88rem; }
.dc-slots{ display:grid; gap:.55rem; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); }
.dc-slot{ position:relative; display:block; text-align:center; padding:.65rem .4rem; border:1px solid var(--border); border-radius: 12px; background: var(--surface); font-weight:600; cursor:pointer; }
.dc-slot input{ position:absolute; opacity:0; inset:0; cursor:pointer; }
.dc-slot:has(input:checked){ background: var(--primary); color: var(--primary-ink); border-color: var(--primary); }
.dc-slot:has(input:focus-visible){ outline:3px solid var(--ring); outline-offset:2px; }
.dc-summary{ background: var(--surface-2); border:1px solid var(--border); border-radius: var(--radius); padding: 1.25rem; }
.dc-summary h2{ font-size:1.25rem; margin-bottom:.7rem; }
.dc-summary dl{ display:grid; grid-template-columns: auto 1fr; gap:.4rem 1rem; margin:0; }
.dc-summary dt{ color: var(--muted); font-size:.9rem; }
.dc-summary dd{ margin:0; font-weight:600; text-align:right; }
.dc-detail-list{ display:grid; gap:.5rem 1.2rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); margin: 0 0 1.5rem; }
.dc-detail-list div{ background: var(--surface); border:1px solid var(--border); border-radius: var(--radius-sm); padding:.8rem 1rem; }
.dc-detail-list dt{ color: var(--muted); font-size:.8rem; text-transform:uppercase; letter-spacing:.06em; font-weight:600; }
.dc-detail-list dd{ margin:.2rem 0 0; font-weight:600; overflow-wrap:anywhere; }

/* Misc */
.dc-img-frame{ border-radius: var(--radius); overflow:hidden; border:1px solid var(--border); background: var(--surface-2); }
.dc-equip{ display:grid; gap:1rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); }
.dc-equip article{ background: var(--surface); border:1px solid var(--border); border-radius: var(--radius); padding:1.2rem; }
.dc-equip h3{ font-size:1.08rem; }
.dc-equip p{ color: var(--muted); font-size:.94rem; margin:0; }
.dc-visually-hidden{ position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); }

/* Mobile hero and controls, last so they win over the base rules */
@media (max-width: 720px){
  .dc-hero{ min-height: 0; }
  .dc-hero-in{ padding: 3.2rem 0 2.6rem; }
  .dc-hero-video-btn{ position: static; text-align: left; margin-top: 1rem; }
  .dc-hero-video-btn .dc-video-note{ max-width: none; }
}
`
