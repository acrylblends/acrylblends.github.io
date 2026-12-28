<p align="center"><img src="assets/logo/acryldaw-logo-512.png" width="140" alt="ACRYLDAW"></p>

# ACRYLDAW

**The studio an agent can play.**

A local-first music studio that runs as an [ACRYL Blend](https://acrylblends.github.io/blends/media/music): generate songs with models on your own machine, arrange them on a timeline, mix, score, and let an agent read and drive the whole session. No cloud, no account, no upload.

<p align="center">
  <a href="docs/demo.mp4"><img src="docs/demo.gif" alt="A 23-second tour: the home page, the Lo-fi template playing, Write mode with seven controls, More, and the Mix console" width="900"></a>
</p>
<p align="center"><i>▶ 23 seconds, recorded from the running studio, <b>with the music it plays</b> — <a href="docs/demo.mp4">the mp4</a> (the GIF is silent)</i></p>

## What it is

Two parts that ship together:

| | |
| --- | --- |
| **The studio** | A Vue 3 interface served by the blend: Create, Library, Editor, Models, Notes. |
| **The engine** | A local FastAPI process (`backend/`) that keeps projects, stores audio, runs the generation queue and starts the model engines. |

The blend is the app: `blend.yaml` lists the plugins, and the studio's pages and its `/api` are served by the `daw` plugin. The engine is optional in the sense that the interface still loads without it — it says the engine is offline — and required for generating and for the project library.

## Status

The 0.9–0.19 programme is delivered slice by slice (see [CHANGELOG.md](CHANGELOG.md)). The **Harmony** workspace (own chord & progression pack, progression editor, moods, identify, MIDI numbers and the harmony agent tools) completes the ACRYL Composer parity. 0.15.4–0.16.1 brought ACRYL Composer's harmony workstation into the studio (hook lab, lead-sheet charts, circle of fifths and Identify, sampled piano, backing-track styles, melody scratchpad, transpose, falling-note roll); 0.17 adds takes and comping, a tempo map at bar boundaries, and windowed playback for long used ranges. What is deliberately open, and why, is short and written down in [specs/OPEN.md](specs/OPEN.md): the frame's chat result cards and the shell-owned installers, auto-update and desktop menus — every app-side item of the backlog is in.

## Quick start

```sh
git clone https://github.com/acrylblends/13-acryl-daw.git
cd 13-acryl-daw
npm install
npm run dev
```

`npm run dev` opens the ACRYL frame: the studio in the centre, the branches and versions on the left, and the agent's chat on the right — that chat is how the app is driven, and it gets the studio's tools. Open the address it prints, and connect a model once in **Settings → Models**.

`npm start` serves the same studio on its own, at the root, with no frame and no chat: the page for someone who only wants to compose. On first run the studio starts the engine by itself when `backend/.venv` exists; to make it:

```sh
backend/run.sh          # creates backend/.venv, installs requirements, serves on 127.0.0.1:9123
```

The engine can also run on its own (`backend/run.sh`, or `prod_run.sh` which builds the interface and serves everything from the engine's port); the blend finds it at `ACRYLDAW_API` (default `http://127.0.0.1:9123`).

## Models

The engines are not bundled: each one downloads its weights from Hugging Face, on demand, and only when you ask.

* **Models and settings** (`/models`) has a page per engine with its parts, sizes and a download button; downloads run in the background and one at a time.
* **ACE-Step 1.5** — songs and instrumentals from a description, fast, covers and repaint.
* **YuE2-3B** — whole songs with vocals, and the notes they sing.
* **Stable Audio 3** — sounds, loops and fill-ins, on the GPU or the CPU (the Samples panel in the editor goes through the CPU build, so a kick does not unload the model that is loaded).
* **ACE Music V1 Flash** — songs up to ten minutes, notes, covers.
* **Demucs** — stems for any track.
* **Covers** — album art drawn locally.

A GPU is strongly recommended (CUDA or Apple Metal); the header shows what is free and what each engine is holding. Everything except generation — the editor, the mixer, the library, uploading your own audio — works without any model at all.

## The studio

* **Changed elsewhere** — if an agent's tool or another window saves the open project, a banner offers to reload the server's version (kept as one undo step — Undo restores your copy) or keep yours.
* **Write and Mix** — the editor's mode switch: Write keeps seven controls at rest (Play, zoom, tempo, tools, Magnet, Loop, More), Mix shows the console.
* **Keyboard first** — a skip link to the studio, one focus ring for every control, Space / Q (quantize) / `?` shortcuts, reduced-motion honoured.
* **Languages and direction** — 18 languages, English by default; Arabic, Persian and Hebrew mirror the chrome while the timeline stays left-to-right.
* **Show me** — the tour plays in a dialog, with one click to open the Lo-fi template and try it.
* **Reference from the timeline** — select a clip or use the loop region, press Reference, pick ACE-Step, Stable Audio or ACE Music: Create opens with that audio as the form's reference.
* **Request details** — the ⓘ on a take shows what its job was asked: engine, style, seed, length, lyrics and the stored request fields.
* **Prompt history** — every prompt a generation used is remembered per engine; the Create page's History dialog searches, filters by engine, and puts one back into its form.
* **Edit in the staff** — Score opens the selected MIDI clip in the full score editor (piano roll, staff, properties, ABC); Apply writes the notes back.
* **Piano roll** — Notes opens the selected MIDI clip as a grid: click adds, drag moves, the right edge resizes, double-click removes; Q quantizes.
* **Empty projects** — a hint that says the three ways forward: add a track, drop a file, open the library.
* **Sheet music** — the Sheet page opens a MusicXML file (.musicxml/.xml/.mxl) as staff notation with chord symbols, section marks and bar numbers, and plays it on the sampled piano with a following cursor and highlight (tempo 50–150 %, or Open in the editor).
* **Templates** — six built-in: the three piano starters (Lo-fi, Cinematic, Club — the sampled piano on every lane) and their classic synth twins, plus your own: *Save template* in the editor keeps a project in the browser and lists it on the home page.
* **First run** — a once-only card: three steps to a song, starting from a template that needs no download.
* **Create** — one prompt, or lyrics and a style. Pick the engine, length, takes and tempo; the queue runs locally and the takes land in the library.
* **Library** — every track: generated, uploaded, from the editor. Favourites, folders, collections, tags, search, trash; a track's panel lists the projects that use it (and delete asks once when it is still used) — and a **library drawer in the editor** to place a track on a lane at the playhead.
* **Editor** — a multitrack timeline with **sections** (Intro, Verse, Chorus) that name the parts of a song and loop on a click; cut, trim, split, copy/paste, duplicate and erase clips, with a Ripple mode that closes the gap on delete; drop a `.mid` file on a lane to import its notes (a multi-track file gets a lane per track; an empty project takes the file's starting tempo); snap, loop, tempo, warp; stems; the AI arranger writes new parts into the project; paste a lead-sheet chart ([A] | Fmaj7 Dm7 | % |) to get its sections and a Chart chords lane, with a backing style (pop, ballad, drive: a comping chord lane, bass and a synthesized drum kit on channel 10); a MIDI clip's piano roll has an instrument menu (triangle, sine, square, sawtooth or the sampled Salamander **piano**, CC BY 3.0), transpose buttons (−12, −1, +1, +12 semitones, one undo step) and a **Scratch** mode (record notes with A S D F G H J K over the playhead, quantised to 1/8); a **Roll** view (under More) shows the next 4 seconds of the notes falling onto the twelve pitch classes; The **Harmony** page holds our own generated chord & progression pack (all 22 chord qualities on 12 keys; every 3- and 4-chord path of a mode's seven triads), playable with the studio's piano — edit the progression (move, duplicate, remove), borrow chords (iv, bVI, bVII, bIII, bII), add a bass, choose a drum style, set the tempo 50–150 %, loop it with a metronome, export the MIDI and open it in the editor — moods (Happy…Dreamy) and Surprise me, Identify a pasted progression's keys, a **Voicings** switch (every inversion of every chord — Cmaj7/E …, searchable and sounding from the bass up), a **Sound: Piano | Synth** switch (the Salamander Grand Piano samples, CC BY 3.0, or the plain oscillator voice), **Common** progressions and **Next**-chord ideas, Play on a dropped MIDI file, and a dropped MIDI file's pitch-class numbers with keys and scales; **Record** takes from the microphone into a WAV take on a lane and **Comp** keeps the selected take inside the loop region while cutting the others out of it; a **Tempo map** (under More) sets tempo changes at bar boundaries — the grid, the ruler, the sections and the MIDI export follow them; a channel strip and a master with EQ, compressor, filter, drive, chorus, delay, reverb and bitcrush, **channel presets**, two shared **sends** (reverb and delay buses every channel can feed), and **per-section volume overrides** (a section can make a lane quieter or louder for its bars, in playback and in the render); export WAV/MP3, a MIDI file of the notes, a MusicXML score, stems or DAWproject — the whole project, the loop region, the selected clip, one section, or one lane — or a ZIP of every section as its own WAV — with an optional loudness target (−14 LUFS streaming, −9 club); WAV exports carry LIST/INFO tags and MP3 exports ID3 tags (title, artist, date, tempo, software); the MIDI export marks every section with a marker.
* **Notes** — the score YuE2 and ACE Music sing, editable, with MIDI and MusicXML import and export.
* **Automation** — a strip under each lane: click to add volume points, drag to shape the curve; the engine ramps the gain in playback and export.
* **Export progress and cancel** — the offline render suspends between slices to report a percentage and to stop when Cancel is pressed.
* **Non-blocking export** — the WAV/MP3 encode runs in a Web Worker (with a chunked main-thread fallback), so the page stays responsive while a long mix writes.
* **Warp cache** — a stretched clip is computed once and kept in IndexedDB, so reopening a project plays warped audio at once.
* **Long audio** — a long recording is decoded only for the range its clips use: a WAV by range requests with a fresh header, any other format by the engine's ffmpeg `/excerpt` endpoint (5.1 MB instead of the whole file for a 180 s MP3 with a 10 s clip); a clip using more than 60 s of a recording is decoded in 30 s windows while the playhead advances (and wholly for an export).
* **Diagnostics** — a drawer with the audio context state, sample rate, base latency, lanes, clips, notes, sections, the last render time, the decoded audio memory (MB · seconds · buffers) and the JS heap; warns past 512 MB decoded; an unchanged project's repeat export reuses the last render (shown as *reused*).
* **Theory** — three tabs: the project's key and a chord with its Roman numeral per bar; the **circle of fifths** (pick a key, read its scale, triads, sevenths, modes); **Identify** (click notes or type a chord symbol → the chord, the keys it fits, the scales that contain it). The harmony engine comes from ACRYL Composer (scales, chords, keys, circle of fifths, `/api/harmony`).
* **Models and settings** — what is installed, what is downloading, downloads and deletions, the assistant's model, the interface language, and the theme (System, Dark, Light).

## The agent

The app is built to be driven, and the agent lives in the ACRYL frame, not in the page: in `npm run dev` the right-hand panel is the frame's chat (Chat, Claude Code, Codex, Pi, Terminal, Files, Git), with its model chosen once in **Settings → Models**. There is no agent UI inside the studio.

What the chat gets is the studio:

* **tools** — `daw_status`, `daw_projects`, `daw_project`, `daw_create_project`, `daw_rename_project`, `daw_tracks`, `daw_jobs`, `daw_generate`, `daw_sketch`, `daw_set_tempo`, `daw_open_editor`, `daw_sections`, `daw_add_section`, `daw_set_section`, `daw_move_section`, `daw_duplicate_section`, `daw_analyse`, `daw_play`, `daw_stop`, `daw_harmony`, `daw_mix` (a lane's or the master's level, pan, mute, solo, sends), `daw_section_mix` (a section override), `daw_loop` (the loop region — a section, a span of seconds, the whole project, or off), `daw_transpose` (shift the MIDI notes of a project or lane by semitones), `daw_chord` (read a chord symbol to numbers), `daw_identify` (pitch classes → the chords, keys and scales they fit), `daw_scales_for` (the scales of a chord), `daw_keys` (a progression → the keys it fits, with Roman numerals), `daw_mood` (a mood's mode, tempo and progression, or a Surprise me), `daw_pack` (search our own chord & progression pack), `daw_progression` (write a chord progression into a project as Chords/Bass/Drums lanes): read the engine, create, rename, retune and open arrangements, search the library, watch the queue, submit an ACE-Step request, write a whole arrangement — or a monophonic Hook — from one sentence (no model needed), name, add and move the sections of a song, measure a render (peak, RMS, loudness, bands) to describe it, and press play/stop on the open page.
* **the door** — `.acryl/bin/acryl look`, `act`, `frame` and `window`, which read the open page as text and click, type, navigate, play and switch the frame like a person. The same verbs are tools in the chat (`door_look`, `door_act`), so "press play" works;
* **the canvas picker** — Select in the frame bar turns a click on the studio into a "Selected: …" chip the next message carries.

The home page opens on three piano starters — Lo-fi, Cinematic, Club — that are ordinary projects with their notes written on the sampled Salamander piano (with a · synth twin of each on the old oscillator voices), so the first thing a person can do works with nothing installed and sounds like a real instrument.

`daw_sketch` is the writing one: “dark 8-bar intro, night train” becomes A minor at 84 BPM, `i–VI–III–VII`, three MIDI lanes — a chord pad, a bass and a melody — in a saved project the editor opens and plays. A `style` (`pop`, `ballad`, `drive`) turns the pad and bass into comping and a bass line and adds a Drums lane (channel 10, with a fill every fourth bar); `hook: true` writes a Hook or a Hook-lab take from a lyric. It needs no engine and no model, so it works before anything is downloaded. It takes any scale from the harmony engine (`scale: "major:1"` is Dorian) and names the chord of every bar (`Dm7`, `Am7b5`, …). With `hook: true` the melody lane becomes a **Hook**: a monophonic lead locked to one rhythm cell (`straight`, `syncopated`, `dotted`), built from one-bar motifs that repeat and vary (`motif`: `aaaa`, `aaab`, `abab`, `aabb`, `abcd` — A A A B is three statements and a changed fourth) and following a contour across each 4-bar phrase (`contour`: `rising`, `falling`, `arch`, `wave`, `flat`). Deterministic and engine-free: the same input writes the same notes; the chord bed and bass stay underneath. With a **`lyric`** the hook lab takes over: its **syllables become the rhythm** (one note per syllable, on the chosen skeleton, cut to the syllable count), the contour shapes the line across the phrase, and the strong beats land on the bar's chord tones; `seed` (default 1) makes a take recallable and `take` (1–4) picks one of four takes — arch·straight, rising·syncopated, falling·dotted, wave·quarters — each with its own seed.

A new project the agent creates opens with two lanes, a master and a tempo, so it is a real arrangement and not a blank page.

Thirty-one tools, from reading the engine to pressing Play on the open page:

- `daw_status`, `daw_projects`, `daw_project`, `daw_create_project`, `daw_rename_project`, `daw_tracks`, `daw_jobs`, `daw_generate`
- `daw_sketch`, `daw_set_tempo`, `daw_open_editor`
- `daw_sections`, `daw_add_section`, `daw_set_section`, `daw_move_section`, `daw_duplicate_section`
- `daw_harmony`, `daw_mix`, `daw_section_mix`, `daw_loop`, `daw_transpose`
- `daw_chord`, `daw_identify`, `daw_scales_for`, `daw_keys`, `daw_mood`, `daw_pack`, `daw_progression` (the harmony tools; pure ones work without the engine)
- `daw_analyse` (peak, RMS, loudness, clipping, bands of a render), `daw_play`, `daw_stop`

See the docs portal's **Milestones** page, `specs/ROADMAP.md` and `specs/OPEN.md` (what is open and why) for the state.

## The blend

| Row | What it does |
| --- | --- |
| `daw-backend` | Starts the Python engine when it is not answering, stops it with the app. |
| `daw` | Serves the built interface, `/docs`, and `/api/*` forwarded to the engine. |
| `daw-tools` | The studio's thirty-one tools for the frame's chat (DSH `defineTool`). |
| `daw-commands` | Three slash commands for the composer: `/daw-open <project>`, `/daw-play`, `/daw-stop` (host-side, no model message). |
| `harmony` | The music-theory service (scales, chords, keys, Roman numerals) at `/api/harmony`. |
| `sandbox`, `extensions`, `plugin-share` | The sandbox installed plugins run in, the plugins themselves, sharing. |
| `routes`, `acryl-node-server`, `acryl-door`, `home`, `router` | The app's own pages, the server, the door, home widgets, routing. |

## Development

```sh
npm run dev        # the ACRYL frame at /app: chat, panels, Settings — the development surface
npm test           # node:test: studio row, agent tools, and the render budget (schedule + encode 60 s under 20 s)
npm run check      # tsc --noEmit
npm run lock       # record what the app is built from

node scripts/check-archive.mjs  # unpack the published store archive, start it, check UI + docs (browser part with playwright-core)
cd frontend && npm run build   # rebuild the interface into frontend/dist
```

`frontend/dist` is built, not committed. The studio row serves it and says what to run when it is missing.

## Changelog

The steps, one version at a time: [CHANGELOG.md](CHANGELOG.md).

## License

MIT — see [LICENSE](LICENSE). The sampled piano is the Salamander Grand Piano by Alexander Holm, CC BY 3.0 (attribution in `frontend/public/piano/ATTRIBUTION.txt`, served with the app).
