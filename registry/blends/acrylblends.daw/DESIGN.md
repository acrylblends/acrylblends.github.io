# ACRYLDAW — design system

The studio should feel like an instrument on the desk, not like an AI product. The previous look — violet-to-pink gradients, glow, uniform 16 px cards on blue-black — was the house style of every AI demo, and it cost trust. The current world is **warm graphite, one amber signal, and the operating system's own type**.

## Type

- Interface: the system UI face (`-apple-system`, `Segoe UI`, `Roboto`). It reads native on the machine the person is already using, like GarageBand's SF Pro, and stops the app from looking like a web template.
- Numbers and time: `ui-monospace`, tabular. The transport time, BPM, bars and meters are readouts; they get the monospace treatment (the one thing worth taking from Winamp).
- Scale: 12 / 13 / 14 / 15 px for UI, 20 / 24 / 28 for headings, weight 600, tracking -0.01em to -0.02em on headings. No all-caps labels except 10–11 px eyebrow text.

## Colour

Two themes and a system default (`data-theme="dark" | "light"`, absent = system). Tokens live in `frontend/src/style.css` (`@theme` + `html[data-theme='light']`).

**Dark (graphite).** bg `#121110`, panel `#1a1816`, panel-2 `#221f1c`, border `#36322c`, text `#f2ede4`, dim `#a9a196`.
**Light (paper).** bg `#f5f2ea`, panel `#fffcf5`, panel-2 `#ece7dc`, border `#d6cfc2`, text `#1f1c17`, dim `#5d574c`.

**Signal.** Amber `#e0a252` (dark) / `#a5650f` (light) for the one accent: active tab, selection, focus. White-on-amber is unreadable, so filled buttons use `--color-accent1-strong` (`#9a5b12`). Play is green (`--color-status-done`), record and failure red (`--color-status-failed`); nothing else is saturated.

**Track colours** are muted material tones — plum, steel, teal, moss, olive, brass, clay, rust, rose, slate — so a project reads as a score, not a rainbow.

**Banned:** violet/pink gradients (the logo keeps its own), glow shadows on chrome, saturated fills behind text, a second accent competing with amber.

## Shape and depth

- Radius: **3 / 5 / 6 / 8 / 10 / 12 px** (`sm … 3xl`), 6 px on controls, 8 px on panels. GarageBand-sized corners: a key, not a card.
- **Segmented controls** (`.seg`): one frame, 1 px dividers, the active segment filled with the signal colour and near-black text. Toggles that stand alone use `.tg` and fill when on. No pills, no glow.
- Borders 1 px at `--color-border`; separation comes from tone, not shadow.
- Shadow only on popovers and modals. No inner glow, no frosted glass except the header's 90% backdrop.
- Icons: stroke 1.8–2, 16–18 px, monochrome `currentColor`; never emoji.

## Layout

- Header 64 px: brand, sections, status. Content max 1920 px for wide pages, 1200 px for reading.
- The timeline is the biggest thing on the screen in the editor; the chrome never takes more than one 56 px band.
- Write mode shows at most seven controls at rest (constitution).

## Motion

150–200 ms ease for fades and transitions, `motion-reduce` respected everywhere. The playhead is the only thing that moves continuously.

## Surfaces

| Surface | Mode | Notes |
|---|---|---|
| Studio (home, create, library, editor, models) | Operate | Density and consistency; brand in details |
| `/docs` portal | Read | The dark portal carries the same palette |
| Store page | Persuade | Screenshots and the tour do the talking |
