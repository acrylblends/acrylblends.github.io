# Tasks: Composer UX refactor and debt

Legend: **P0** must ship for 0.10.0 · **P1** next · **P2** after · proof is what closes the item.
Every item names its proof; an item without one is a wish and does not belong here.

## Decisions this ledger waits on

- **Q1** Inspector vs a dedicated Chords screen → blocks T006–T007.
- **Q2** Focus mode: hide the rail or keep icons → blocks T005.
- **Q3** Chart editing in place or a separate editor → blocks T010–T011.
- **Q4** Which two generators first → orders P3.

## P0 — one document, one context

- [ ] **T001** `document.js`: pure model `{ key, mode, sections, melody, style, bpm }`, `serialize`/`parse`, versioned. *Proof: unit tests, round-trip.*
- [x] **T002** Migrate the Compose progression, Chart text, Hook takes and melody into the document; delete the duplicated screen state. *Proof: state fields are accessors over one document object; reload keeps key 6, 3 chips, 16 melody notes, 132 BPM; a recorded melody round-trips; screenshot persistence.png.* duplicates remain)
- [x] **T003** Persist the document on every change (debounced), restore on load; a corrupt or old payload falls back cleanly. *Proof: reload test (key 6, 132 BPM, 2 chips kept); corrupt-payload test; screenshot persistence.png.*
- [x] **T004** Context bar: key, mode, style, tempo above the screens; every screen reads it. *Proof: screenshot of each screen with the bar; screenshot context-bar.png.*
- [x] **T005** Focus mode: collapses the rail and the wheel/key panels, gives the roll the height, remembered per user. *Proof: screenshots of both states; no layout JS; screenshot focus.png.*

## P0.5 — global search

- [x] **T005b** Global search in the shell: the title and description of every screen, plus the chord symbols and numbers of the current document; `/` focuses it, ↑/↓ moves, Enter opens, Esc closes. *Proof: keyboard script; a screenshot of the open results.*

## P1 — inspector and keyboard

- [x] **T006** Inspector rail: the selected chord's numbers, function, voicings, alternatives. *Proof: screenshot + one test of the data it shows.*
- [ ] **T007** Inspector actions: revoice (drop-2, open), substitute (tritone, relative), borrow. *Proof: tests per action on the chord model; screenshot.*
- [x] **T008** Command palette (`⌘K` / `/`): screens, transport, generate, export. *Proof: palette command table tested; keyboard walkthrough; screenshot palette.png.*
- [x] **T009** Shortcuts: `space` play/stop, `1`–`5` screens, `esc` closes palette/inspector. *Proof: Playwright keyboard script.*

## P2 — editing and drag

- [x] **T010** Chart: click a bar, edit its chords in place, insert/delete bars, hear the bar. *Proof: interaction test; screenshot.*
- [ ] **T011** Drag a chord from Pack onto a bar of the chart. *Proof: Playwright drag test.*
- [ ] **T012** Undo/redo over document actions. *Proof: unit tests on the history stack.*

## P3 — the generators the reference apps have and we do not

- [x] **T013** Voicings: drop-2, drop-3, open, shell, quartal, from any chord. *Proof: tests against known voicings; inspector shows them.*
- [x] **T014** Reharmonizer: per-bar suggestions ranked by function distance, with the reason. *Proof: tests on a ii–V–I and a modal tune.*
- [ ] **T015** Walking bass: quarter notes, approach notes, chromatic or scalar. *Proof: tests; style menu; own MIDI track.*
- [x] **T016** Scale harmonizer: melody → a chord per note, voices configurable. *Proof: tests; Hook screen.* (done as per-note stacked chords; interval harmonies are T068)
- [ ] **T017** Note patterns: a cell of degrees repeated through the changes, with density/range/direction. *Proof: tests; the cell survives a key change.*
- [ ] **T018** Rhythm patterns: a 16-step grid per part (kick, snare, hat, comp), replacing the four fixed styles. *Proof: tests; screenshot; export.*
- [ ] **T019** Scale families: walk a family's modes, with the parent named in numbers. *Proof: tests over the four families; screenshot.*
- [ ] **T020** Chord finder: cycle the inversion of a found chord and show it on the twelve keys. *Proof: test; screenshot.*

## P4 — the surface

- [ ] **T021** Refresh demo (MP4 + GIF) and all store screenshots to the new shell. *Proof: live assets.*
- [ ] **T022** Docs: Inspector, Focus mode, Keyboard, Voicings pages. *Proof: docs portal build.*
- [ ] **T023** Acceptance walkthrough for a clean profile, run twice. *Proof: `acceptance/walkthrough.md`.*
- [ ] **T024** Store page copy: the five screens, the piano, the chart reader; no claim that is not shipped.

## P5 — sound and performance

- [ ] **T025** Piano loading: start the fetch on idle, not on the first note; show a small “loading piano” state. *Proof: network waterfall screenshot.*
- [ ] **T026** Voice budget: cap concurrent voices, release stopped sources, never stack previews. *Proof: a stress test that plays 64 notes and reports the node count.*
- [ ] **T027** Offline: the app works with the samples cached and degrades to the oscillator without them. *Proof: Playwright with the route blocked.*
- [ ] **T028** Mobile/narrow layout: the rail becomes a bottom tab bar, the transport wraps. *Proof: screenshots at 390×844 and 768×1024.*

## P6 — accessibility and i18n

- [ ] **T029** Focus rings, roles and labels on the wheel, keys, chips and transport. *Proof: axe scan clean; keyboard walkthrough.*
- [ ] **T030** Contrast pass on both themes against WCAG AA. *Proof: contrast report per token pair.*
- [ ] **T031** `prefers-reduced-motion` honoured by the roll. *Proof: emulated media test.*
- [ ] **T032** Strings extracted to one table; a second locale proves the mechanism. *Proof: pseudo-locale screenshot.*

## P7 — distribution

- [x] **T033** `scripts/release.mjs`: bump `blend.yaml` + `package.json`, regenerate the lock, sync the registry entry, update `registry/index.json`, tag and push. *Proof: a dry run on a scratch clone; drift test between the two version lines; this release was cut by the script.*
- [ ] **T034** CI: run `npm test`, `npm run check` and the Playwright walkthrough on every PR. *Proof: a red build on a deliberately broken branch.*
- [ ] **T035** Desktop: start from a clean machine (no Electron cache) and assert the window opens. *Proof: a scripted run from an empty cache.*
- [ ] **T036** WebBoxes: document the box update beside the registry update, with the 120 s `box_exec` limit. *Proof: docs page.*

## P8 — playback and practice (from Orfeo)

- [x] **T037** Time signature (3/4, 4/4, 6/8) with bar/beat display; the metronome accents the first beat of the bar. *Proof: tests on the beat maths; screenshot of 3/4.*
- [x] **T038** Tap tempo: four taps set the BPM, averaged, clamped 40–200. *Proof: unit test on the averaging; a tap sequence in the walkthrough.*
- [x] **T039** Count-in: one or two bars before playback or recording, audible and shown. *Proof: a scheduled count-in test; screenshot.*
- [ ] **T040** Speed ramp: 50% → 100% over N passes, then stay. *Proof: test of the ramp schedule; a recorded run.*
- [x] **T041** Loop a bar range (A/B) and a loop-restart bar. *Proof: scheduler test on the range; screenshot.*
- [x] **T042** Chord prompter: current and next chord, large, above the roll, in numbers with the letter gloss. *Proof: screenshot during playback; test of the lookup.*
- [ ] **T043** Live chord detection: while keys are held, name the chord and its key. *Proof: test on held-note sets; a keyboard script.*
- [ ] **T044** Transpose ±12 with the resulting key named, applied to what is heard and seen. *Proof: test; screenshot.*
- [ ] **T045** Step-through: advance chord by chord manually, at the person's pace. *Proof: a keyboard script.*

## P9 — tracks, mixer, instruments (Orfeo console and JJazzLab mixer)

- [x] **T046** Track model: one per part (chords, bass, drums, melody, extra), owned by the document. *Proof: unit tests on add/remove/rename.*
- [x] **T047** Mixer: per-track volume, mute, solo, pan, persisted with the document. *Proof: test of the mix state; screenshot.* (first cut: per-track gain and mute in the panel; sends and meters remain)
- [x] **T048** Instrument per track: piano, electric piano, upright bass, strings, from the sample sets we ship or the synth. *Proof: each instrument plays a test note; screenshot of the picker.*
- [ ] **T049** Master limiter/compressor so dense chords do not clip. *Proof: a 12-note chord peaks under 0 dBFS in an offline render.*
- [ ] **T050** Level meters per track and on the master. *Proof: screenshot; no layout thrash (measured frame time).*

## P10 — import and export (both tools)

- [ ] **T051** Import MusicXML: notes, rests, chords; a melody becomes a take. *Proof: two fixtures (a simple lead sheet, a two-voice piece).*
- [ ] **T052** Import an iReal Pro style chart text and reconcile it with our parser. *Proof: three real iReal charts parse to the same bars.*
- [ ] **T053** Import Guitar Pro and karaoke `.kar` — lowest priority, behind a flag. *Proof: one fixture each, or a documented refusal.*
- [ ] **T054** Export MIDI with track names, program changes and a tempo map, not only notes. *Proof: re-open the export in a parser and assert names, programs, tempo.*
- [ ] **T055** Export the chart as text that our own parser reads back unchanged. *Proof: round-trip test.*

## P11 — arrangement and variation (JJazzLab)

- [ ] **T056** Per-section style and variation: bass 2-feel / walking / double-note, drums brushes / ride, fill policy. *Proof: tests per variation; screenshot of the section inspector.*
- [ ] **T057** Humanise: velocity and timing jitter, and a different variation every fourth pass so a loop is not boring. *Proof: a statistical test on the jitter; a recorded 8-pass loop.*
- [ ] **T058** Sections as first-class objects: intro, verse, chorus, ending, with bar counts and repeats. *Proof: model tests; the chart screen renders them.*
- [ ] **T059** Song memo and per-section notes, saved with the document. *Proof: persistence test.*
- [ ] **T060** Quantise chart bars to 1/8 and 1/16. *Proof: tests on both grids.*

- [ ] **T061** Effects sends per track: reverb and chorus, with a master return (the console in both reference apps has them). *Proof: a test that a send changes the mix; screenshot of the console.*
- [ ] **T062** Recent files and a small library of what has been opened, beside the Pack. *Proof: persistence test; screenshot.*

## Deliberately not taken (and why)

- **Hand assignment / hand colouring** (Orfeo): piano-practice tooling; our unit is the harmony, not a hand.
- **61/73/88-key hardware layouts**: the twelve-number axis is the point; a hardware keyboard map belongs to a different app.
- **VST / FluidSynth / virtual MIDI cables** (JJazzLab, Orfeo): desktop plugin hosting; the web app cannot host a VST, and we ship samples instead.
- **A full rhythm-engine GUI** (JJazzLab's groove editor): T018 and T056 cover the need as patterns and variations; a groove DSL is a separate milestone.

## Tonal.js app parity (audit 2026-12-16)

The reference is the Tonal apps index: twelve apps. Five we cover in some form; seven are partial or missing.

| Tonal app | Ours today | Task |
|---|---|---|
| Chord finder | Identify + `/harmony/chord` | covered; T020 for inversion cycling |
| Scale chords | key panel: diatonic sevenths of 9 scales | **T063** |
| Key explorer | wheel, key, modes, related scales | **T064** |
| Chart reader | sections, bars, `%`, edit in place | **T065, T066** |
| Scale families | modes on a root, parent named | **T067** |
| Scale harmonizer | per-note stacked chords (0.11) | **T068** |
| Voicings | per-chord inversions, drop, shell, quartal | **T069** |
| Rhythm patterns | four fixed styles | **T070** |
| Note patterns | Hook contours; no pattern through a chart | **T071** |
| Walking bass | roots and fifths only | **T072** |
| Reharmonizer | per-chord alternatives in the inspector | **T073** |
| Song roadmap | sections and bars | **T074** |

- [x] **T063** Scale chords for any scale in the catalogue (92), with triads, sevenths, quartal and second stacks, filterable by type. *Proof: table tests; stack/size picker in the key panel; screenshot scales.png.*
- [x] **T064** Key explorer: secondary and substitute dominants with their ii, chord scales per chord, and major + natural/harmonic/melodic minor as key types. *Proof: tests on C major and A harmonic minor; panel in Identify; screenshot key-explorer.png.*
- [x] **T065** Chart reader: repeats `|: :|`, numbered endings, and D.S. al Coda. *Proof: three charts through the parser; playback order asserted; roadmap badges; screenshot endings.png.*
- [x] **T066** Chart analysis: every symbol's notes, family, complexity and roman numeral in its key. *Proof: a table on the standard chart; screenshot analysis.png.*
- [x] **T067** Scale families side by side, and which of their modes fit a given chord. *Proof: tests over major/harmonic minor; panel in Identify with a chord filter; screenshot families.png.*
- [x] **T068** Harmonies in thirds, sixths and tenths under a melody, with a consonance rating. *Proof: tests on the intervals; Hook screen; screenshot intervals.png.*
- [x] **T069** Progression voicings: smooth voice leading across a chart, tensions, rootless and So What voicings, drop-2 and spread. *Proof: a voice-leading test; inspector shows rootless and So What; voice-leading view; screenshot voice-leading.png.*
- [x] **T070** Rhythm patterns: Euclidean rhythms, claves, and the metrics (evenness, oddness, depth); lay them over a meter and hear them with drums. *Proof: tests on the metrics for a known rhythm; screenshot rhythms.png.*
- [x] **T071** Note patterns: arpeggios and cells over a chart's sections and repeats, with register and rhythm. *Proof: a pattern over 8 bars asserted; Chart screen; screenshot note-pattern.png.*
- [x] **T072** Walking bass over a chart: a target per chord, an approach into the next, two-feel in the head and a ride. *Proof: line test on an F blues; screenshot.*
- [x] **T073** Chart-level reharmonization: a per-bar choice of substitutes, heard in sequence, melody following the changes. *Proof: tests on the ii–V–I chart; Chart screen; screenshot reharmonize.png.*
- [x] **T074** Song roadmap: iReal playlists and links, key areas over time, pivot chords between them, named progressions, and every chord's numeral in its own key. *Proof: tests on two playlists; Roadmap view on the Chart screen; screenshot roadmap.png.*

## Melody (specs/003)

- [x] **T075** Groove-locked hooks (rhythm pattern onsets → takes). *Proof: tests that every onset sounds and no rest does; screenshot.*
- [x] **T076** Mood → contour, register, tempo. *Proof: table test per mood; screenshot.*
- [x] **T077** Motif development: repeat, transpose, invert, retrograde, sequence. *Proof: tests per transform; screenshot.*
- [x] **T078** Probabilistic steps with a variation each pass. *Proof: seeded statistical test; screenshot.*
- [x] **T079** Markov melody learned from the hook. *Proof: matrix round-trip; screenshot.*
- [x] **T080** "Write melody" over the progression (no lyric, 2/4/8 bars, Safe→Bold). *Proof: tests per dial position; screenshot.*

## Debt ledger (append-only)

- [ ] **D001** `app.js` is ~1,300 lines; split into `screens/`, `transport.js`, `inspector.js`. *Proof: no behaviour change, tests green.*
- [ ] **D002** `index.ts` shell is one template string; move screens to `screens/*.html` or JSX. *Proof: same DOM ids, tests green.*
- [ ] **D003** `composer.command` has no schema; validate at the boundary. *Proof: a rejected malformed command test.*
- [ ] **D004** No e2e in CI; see T034.
- [ ] **D005** Version drift between five files; see T033.
- [ ] **D006** The chart parser ignores repeats `|:` and `:|`; either support them or reject them loudly. *Proof: a test for each.*
- [ ] **D007** `playSong` schedules every bar up front; a 64-bar tune is a long timer chain. *Proof: a lookahead scheduler with a test on the timing maths.*
- [ ] **D008** The audio graph is created on the first click even when the visitor only reads; create it lazily and dispose it on idle. *Proof: a page load with no audio context.*
- [ ] **D009** The docs and the app screenshots are refreshed by hand; automate with the capture scripts. *Proof: one command regenerates them.*
- [ ] **D010** The piano samples are 2 MB of MP3 with no checksum; verify on load and fall back per sample. *Proof: a corrupted sample test.*
- [ ] **D011** `localStorage` is the only persistence; a second tab overwrites the first. *Proof: a two-tab test.*
- [ ] **D012** The prototype and the app drift; generate the prototype's screens from the app's screen list. *Proof: a script that diffs them.*
- [ ] **D013** MIDI import handles `.mid` only; the UI says so, and the limits are documented. *Proof: a refusal message and a docs line.*
- [ ] **D014** The roll is read-only; decide between read-only and an editable piano roll, and write the decision down. *Proof: an ADR.*
- [ ] **D015** The audio graph has no per-track routing, which the mixer needs. *Proof: a routing test before T047 ships.*
