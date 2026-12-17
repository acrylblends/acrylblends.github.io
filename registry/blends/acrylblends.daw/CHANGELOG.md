# Changelog

Every step ships on its own: a version, a tag, a registry entry, a line here. Features land one slice at a time so the trail is readable.

## 0.9.x — the harmony engine and the library safety net

- **0.13.9** — Long-audio guard: Diagnostics now reports the decoded audio the page holds (MB · seconds · buffers) and the JS heap (Chrome), and warns past 512 MB decoded audio; the streaming design (windowed range decode) is written into specs/010 as a note. Verified in the browser: 'Decoded audio 4 MB · 42 s · 3 | JS heap 16 / 4192 MB'.
- **0.13.8** — Render budget in CI: `audio/scheduleClips.ts` (the scheduler, extracted import-free) and a node test that schedules a 60 s, 30-lane, 3000-note project (×10) and encodes its 60 s stereo WAV — measured 69 ms, asserted under 20 s. 59 tests.
- **0.13.7** — RTL rehearsal done: Arabic and Hebrew sessions of home, Create, library, editor and models — `dir=rtl` + `lang` set, no horizontal overflow at 1440×900 or 1280×720, the editor's timeline pinned `dir=ltr`; only console noise is the expected `/api/ace/health` 503 for a stopped engine. Docs gain a 'Languages and direction' section with an Arabic screenshot; 012 marked done; OPEN item removed.
- **0.13.6** — Write and Mix: the editor gains a remembered mode switch. Write shows the lanes with seven controls at rest — Play, zoom, tempo, tools, Magnet, Loop, More — and everything else (Ripple, Automation, Notes, Score, Reference, Library, Theory, Diagnostics, meters, AI arranger, Samples, + Track) behind More; Mix drops the editing toolbar and shows the console under the lanes (the old Mixer toggle is gone). utils/editorModes.ts holds the budget, two tests (58 total). Verified in the browser: write shows More and hides the extras, More reveals them, Mix shows the console and hides the toolbar, the mode survives a reload. Editor screenshot refreshed.
- **0.13.5** — Reference from a timeline lane: the editor's Reference button on a selected clip (with a source URL) sends its audio to ACE-Step, Stable Audio or ACE Music; a `useReferenceStore` handoff is taken once by the form (ace-step: custom mode + reference audio, stable: library pick path, ACE Music: cover source) and Create shows a banner naming the clip. Verified: Night train pad from an editor clip → /create?engine=ace_step → 'Reference from the timeline: Night train pad', and the form's onRefPick logged the loaded file. Screenshot, docs, 005 status, OPEN updated.
- **0.13.4** — Request details: the ⓘ button on a take row opens a dialog with its stored request — engine, title, style/prompt, seed, length, time, lyrics, and the request fields the job kept (guidance_scale, inference_steps, batch_size, …). Verified with a seeded completed ACE-Step job: the dialog showed the prompt, seed 42 and guidance_scale. One screenshot; docs, README, 005 status and OPEN updated.
- **0.13.3** — MIDI tempo on import: dropping a .mid into an empty project takes the file's starting tempo (40–240) as the project BPM, so the grid agrees with the notes; note times are always read through the file's own tempo map. Verified: a 140 BPM file dropped on a new project → BPM 140, one clip.
- **0.13.2** — Encode off the main thread: the WAV/MP3 byte builders moved to import-free cores (`audio/wavBytes.ts`, `audio/mp3Bytes.ts`), a module worker (`audio/encodeWorker.ts`) encodes transferred channel data and returns the bytes; `encodeOffThread` falls back to the chunked main-thread encoders when there is no worker or it fails. Verified: an export in the browser started one worker, downloaded the WAV (24 s) with tags intact. Tests 56/56 (two byte-core tests). 009 marked done.
- **0.13.1** — Export scope: 'Selected clip' exports just the selected clip's range (cut to its timeline start/end, no section overrides folded); file name ' - selection'. Verified in the browser: the option appears when a clip is selected and the WAV downloads. One new test; 54 total.
- **0.13.0** — Closing consistency pass: README's blend table names the harmony row and the twenty-two tools (it still said eleven/nineteen), the docs row table loses a duplicate `daw-tools` line, the plugin tree shows `harmony/`. Final checks: 53 tests, tsc clean, `npm run dev -- --check` every row active (121 rows), entry 0.13.0 live.
- **0.12.8** — Multi-track MIDI import: the parser now keeps track names and per-track notes (`audio/midiParse.ts`, import-free, with a node test); dropping a file with several tracks makes a lane per track (the dropped lane takes the first, the rest are added, named after their track). Verified with a synthetic two-track drop: 3 → 5 clips, Piano/Bass lanes. 53 tests.
- **0.12.7** — The Show me buttons work again: the tour plays in a dialog (the app's own demo.mp4, resolved under the mount — 22.9 s video verified loading), and offers 'Open the Lo-fi template and try it' or the docs. The dead tourOpen ref had no dialog since the home refactor. Verified in the browser: dialog, video loaded, navigation to the editor. Also: 1280×720 and 720×450 (200% of 1440) overflow audit found no horizontal scroll on home, Create, library, editor, models.
- **0.12.6** — Closure pass: specs/OPEN.md lists every open item with its reason; ROADMAP and the docs Milestones table refreshed for 0.12; checks green (52 tests, tsc, `npm run dev -- --check`: every row active, 121 rows).
- **0.12.5** — Prompt history: a prompts table and /api/prompts; the four engines record their prompt on submit (ACE-Step prompt/query, Stable Audio prompt, ACE Music caption, YuE2 style); Create's History dialog lists them newest first with text search, engine filter, Use (the engine's own form insert) and Copy. Verified with seeded prompts: filter, search and Use. Backend needs no engine.
- **0.12.4** — Screenshots refreshed to the current UI: home, editor (new toolbar, export scope, Notes/Score), mixer (Sends, This section), library (used-by, folders), models (Theme), create, sections. Docs, gallery and the registry entry carry the new images.
- **0.12.3** — Edit in the staff: the editor's Score button opens the selected MIDI clip in the full score editor (the ABC model of Create's notes) via a pure bridge (clip notes ↔ score ticks, 3 tests); Apply writes the notes back into the clip. Verified in the browser: the Chords clip opened with its 32 notes in the Instrument voice and Apply closed cleanly. 52 tests.
- **0.12.2** — New tour video (23 s, with the music): home and first-run card, the Lo-fi template playing, its piano roll, the Theory panel, the Automation strips; the export scope is visible in the toolbar. Docs hero, README and the release asset use the new cut.
- **0.12.1** — Piano roll: Notes opens the selected MIDI clip as a grid (a row per semitone, a column per sixteenth) — click adds, drag moves, the right edge resizes, double-click removes; undoable. `audio/midiEdit.ts` pure helpers + four tests; 49 total. Verified: the Chords clip opened with 32 notes and a grid click added one.
- **0.12.0** — Export progress and cancel: the offline render suspends at eight points (OfflineAudioContext.suspend) to report a 0–100% progress and to stop when Cancel is pressed (nothing is written). Verified: cancelling a 5-minute render shows 'Export cancelled.' with no download; a normal export still completes. Two new tests; 45 total.
- **0.11.11** — The loop region is an export scope too: the loop range becomes its own project (clips cut, automation shifted, no sections). Verified: 'Cinematic template - loop.wav' from the editor's scope select. One new test; 43 total.
- **0.11.10** — Export scope: a select beside the format chooses the whole project, one section (its own project: clips cut at its edges, overrides folded into lane volumes, automation shifted) or one lane, for every format; file names carry the scope. Verified: a Chorus WAV (10 s) and a Bass MIDI (2 tracks, no Chords) from the Cinematic project. Three tests; 42 total.
- **0.11.9** — MusicXML export: *MusicXML (score)* writes a score-partwise 4.0 document of the project's MIDI notes — a part per MIDI lane, 4/4 bars, rests, notes tied across bar lines — verified by parsing a real export (3 parts, 24 measures, 76 pitched notes). Three new tests; 40 total.
- **0.11.8** — MP3 exports carry an ID3v2.4 tag (title, artist, date, comment, encoder) and the MIDI export writes every section as a marker in its conductor track. Verified with ffprobe (MP3) and the exported .mid (Intro/Verse/Chorus/Outro). Two new tests; 37 total.
- **0.11.7** — WAV tags: exports write a LIST/INFO chunk (title, artist when set, date, tempo and key when read, software); verified with ffprobe on a real export. `encodeWav`/`encodeWavAsync` take optional metadata; two tests.
- **0.11.6** — Specs sweep: every milestone spec has a status section (shipped / open), the roadmap reflects reality, and the docs portal gains a Milestones page. Small accessibility wins: the timeline is a named region and the playhead a slider with its value; the empty editor links to the docs.
- **0.11.5** — Render reuse: the last offline render is kept with a signature of the project; a second export of an unchanged project reuses it (diagnostics shows *reused*). Changing notes, clips, sections, settings or tempo invalidates it. Loudness targets and format changes reuse the render too (they are applied after it). Two new signature tests; 32 total.
- **0.11.4** — Empty states: an empty/emptied project shows a hint with Add a track and Open the library; the home page says where projects will appear when there are none.
- **0.11.3** — Your templates: Save template in the editor stores the project in localStorage; the home page lists it under Your templates (tempo, bars, open as a copy, remove).
- **0.11.2** — New tour video (25 s, with the music): the home page and first-run card, the Lo-fi template playing, and the Theory, Library, Diagnostics and Automation panels; fresh desktop screenshots stay as they are. README and the docs hero use the new cut.
- **0.11.1** — The agent can mix: `daw_mix { project, lane?, volume?, pan?, muted?, solo?, reverbSend?, delaySend? }` (omit `lane` for the master) and `daw_section_mix { project, section, lane, volume?, muted? }` for a per-section override. Tools clamp to the fader range; 30 tests.
- **0.11.0** — The pre-Blend Electron wrapper (`desktop/`) is removed: the ACRYL frame's `npm run desktop` is the desktop build. `scripts/console.sh` reads the version from the root `package.json`; docs gain a Desktop section.
- **0.10.5** — Volume automation: an Automation toggle in the editor adds a strip under each lane (click adds a point, drag moves it, double-click removes); linear ramps in the engine (playback + render) and straight steps at section boundaries. Verified: automation value 0 on all lanes makes the export silent.
- **0.10.4** — Ripple edit: a Ripple toggle in the editor toolbar; deleting a clip shifts the later clips on that lane left by its length (the project remembers the setting).
- **0.10.3** — Copy and paste: Ctrl+C takes the selected clip, Ctrl+V puts a copy at the playhead (bar-snapped), on the selected lane or the clip's own. Also replaced `structuredClone` of reactive store objects with JSON copies in preset saving and section duplication, so they can't fail on Vue proxies.
- **0.10.2** — Non-blocking encode: WAV and MP3 are written in slices with a yield between them (`encodeWavAsync` / `encodeMp3Async`), so exporting a long mix no longer freezes the page. Verified: the export of the same mix is byte-for-byte equivalent by analysis (peak −4.2, RMS −11.0, −14.0 LUFS, same shape).
- **0.10.1** — Quantize: Q snaps the selected MIDI clip's notes to sixteenth notes (start to the nearest step, length to whole steps; the pure function takes a strength 0–1).
- **0.10.0** — Sketches are scale-aware: `daw_sketch` takes a `scale` id from the harmony engine, returns the scale and a chord symbol per bar (`Dm7 · Am7b5 · Fmaj7 · C`); the chord and melody notes come from the engine's scales.
- **0.9.15** — Warp cache: stretched clip buffers are kept in IndexedDB keyed by source + original BPM + project BPM, so a reopened project warps instantly.
- **0.9.14** — Editor diagnostics drawer: audio context state, sample rate and base latency, project counts (lanes, clips, MIDI notes, sections, duration) and the last render's time.
- **0.9.13** — The frontend lockfile is tracked (CI's `npm ci` needs it); CI and Release build the interface before the tests.
- **0.9.12** — CI and Release build the interface before running the tests (the studio tests read the build).
- **0.9.11** — Release workflow: a v* tag runs typecheck, tests and the interface build, then publishes the release with notes from this file and `docs/demo.mp4`. CI now runs on `main` and checks the Blend (typecheck + tests).
- **0.9.10** — Accessibility: a *Skip to the studio* link as the first Tab, a single focus ring on every control, reduced-motion respected, `<main>` landmark.
- **0.9.9** — Library folders: one level beside collections; a folder in the sidebar filters the list, the track's panel files it (or takes it out); deleting a folder keeps its tracks.
- **0.9.8** — Export the notes: a Standard MIDI File (format 1, 480 PPQ) of every MIDI lane with the project's tempo.
- **0.9.7** — Drop a `.mid` file on a lane: it becomes a MIDI clip with its notes, snapped to the bar.
- **0.9.6** — Batch export: *Sections (one WAV each, ZIP)* — every named part rendered and packed into one archive, loudness target applied.
- **0.9.5** — First-run card on the home page: *Three steps to a song* (open the Lo-fi template, play, change the tempo), shown once, dismissable.
- **0.9.4** — Loudness-targeted export: *As mixed*, *−14 LUFS (streaming)* or *−9 LUFS (club)* next to the format; the render is scaled with a soft ceiling (a −14 export measures −14 on the analyser).
- **0.9.3** — Delete asks once when a project still plays the track (used-by list guards the trash).
- **0.9.2** — A track's panel lists the editor projects that use it, each a link to open that project.
- **0.9.1** — Drag a track from the editor's Library drawer onto a lane; it lands on the bar under the pointer, snapped with Magnet.
- **0.9.0** — Harmony engine ported from ACRYL Composer (`plugins/harmony`: scales, chords, keys, Roman numerals, circle of fifths, `/api/harmony`), a **Theory** drawer in the editor reading a project's notes (key, chord and Roman numeral per bar), and `daw_harmony` for the agent.

## 0.8.x — mixer

- **0.8.0** — Shared sends: one reverb and one delay bus per project, per-channel *To reverb* / *To delay* amounts, in playback and in the stems export.

## 0.7.x — sections

- **0.7.3** — Per-section mute (the M on a selected section silences every lane for its bars).
- **0.7.2** — The registry entry ships the built interface (removed the nested `.gitignore` that dropped `dist`; a store install no longer renders blank).
- **0.7.1** — Duplicate a section (`⧉`) with its clips and its overrides; `daw_duplicate_section`.
- **0.7.0** — Per-section volume overrides: *This section* in the mixer, written at every section boundary in playback and in the export.
- **0.7.0** — Sections: a bar above the timeline (Intro · Verse · Chorus), click to loop, double-click to rename, `+` to add, move with clips; three agent tools.

## 0.6.x — library in the editor, agent, design

- **0.6.1** — The transport time is a monospace readout.
- **0.6.0** — Library drawer in the editor; `daw_play` / `daw_stop` through the door.
- **0.5.1** — GarageBand-crisp controls: smaller radii (3/5/6/8/10/12), segmented controls, no pills.
- **0.5.0** — Channel presets (Warm pad, Tight drums, Bright vocal, Save chain); `/api/analyze` + `daw_analyse`; `daw_move_section`.
- **0.4.1** — Section tools for the agent (`daw_sections`, add, set).
- **0.4.0** — Sections bar + loop + rename in the editor; templates ship with Intro/Verse/Chorus; the tour re-recorded with sound and sections.
- **0.3.5–0.3.0** — The instrument look: warm graphite/paper palette, the system type, System/Dark/Light themes, the frame's chat replacing the template's agent panel (DSH `defineTool` tools).
- **0.3.1** — Home opens on three templates that play with nothing installed; *Show me* plays the tour; the header says *Engine idle*.
- **0.2.0** — `daw_sketch` (one sentence → a three-lane MIDI project); CPU samples documented; demo video.
- **0.1.0** — ACRYLDAW as a Blend: Remiqora's studio rebranded, the Vue interface served by a plugin, `/api` forwarded to the Python engine, eight agent tools, docs portal, registry entry under Media / Music.
