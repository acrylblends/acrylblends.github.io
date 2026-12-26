# ACRYL Composer

<img src="assets/logo.png" alt="ACRYL Composer" width="120">

A composer's harmony workstation, in numbers. Pick a key on the circle of fifths, see its chords and modes, find the
scales that fit a chord (and the chords that fit a scale), and audition the Unison MIDI chord pack by shape.

It is five screens — Compose, Identify, Hook, Chart, Pack — around one transport bar.

It is an ACRYL Blend: a Cordis app whose every part is a plugin, with the ACRYL agent built in. **It opens on the
composer** — the instrument is the first screen, not a starter page.

![The wheel, the key, the pack and the roll on one screen](docs/screenshot.png)

![A file from the pack: notes fall onto the number they belong to](docs/roll.png)

| The key in numbers | The modes and their parents | The pack, searched by shape |
|---|---|---|
| ![key](docs/key.png) | ![modes](docs/modes.png) | ![pack](docs/pack.png) |

| Scales for a chord | A progression, played and exported |
|---|---|
| ![scales](docs/scales.png) | ![progression](docs/progression.png) |

![A pass through a key: pick it on the wheel, add its chords, search the pack by shape, play the progression](docs/demo.gif)

**Watch it in action** (11 s, nothing to install): [demo.mp4](https://acrylblends.github.io/registry/blends/acrylblends.composer/docs/demo.mp4)
plays in the browser, and the [store page](https://acrylblends.github.io/blends/media/music/acrylblends.composer/) plays it in its slider.

## The number system

Everything is a pitch class from **1 to 12**: `1 = C`, `2 = C#`, … `12 = B`. Sharps only — no flats, no enharmonic
aliases, no direction. An interval is a subtraction; a chord is a set relative to its root; a mode is a rotation of a
parent scale. `1 3 5 6 8 10 12 13` is a major scale written out from C.

## What it does

- **Circle of fifths**: 12 segments, major outer ring and relative minor inner ring; click to pick a key.
- **The key**: its scale (shape, positions, step pattern, parent key), its diatonic triads and sevenths with Roman
  numerals, and common progressions played in the key's own numbers.
- **Modes**: the seven modes on the current root, each with the parent key it belongs to.
- **Scales for a chord**: type `1,5,8,12` or `Bb7` and get every scale that contains it, the chord's own root first.
- **The pack**: the Unison MIDI pack indexed by content — 2,176 files, ~180 distinct shapes — searchable by key,
  degree, name or exact numbers, played through a small Web Audio synth, and added to a progression.
- **Any MIDI file**: drop a `.mid` (or choose one) and it becomes numbers — its pitch classes, the scales that
  contain them, and the roll playing it. Not just the pack.
- **Identify**: click notes on the twelve keys and the page names the chord and ranks the keys it fits, with Roman
  numerals; or paste a progression (`C, Am, F, G`) and get its key. Two directions, one panel.
- **Moods**: Happy, Sad, Dark, Epic, Dreamy — each sets a mode, a tempo and a progression; *Surprise me* picks a
  random key and mood and plays it.
- **Backing track**: the progression plays a bar per chord at 40–200 BPM, looped if you want, with a metronome over
  it, then exports as MIDI.
- **Tempo and transpose**: 50–150% and ±6 semitones, applied to what you hear and to the roll — transposition is
  addition in `1–12`.
- **A sampled piano**: the Salamander Grand Piano, ~2 MB of samples shipped with the app, decoded once and played
  offline (CC BY 3.0, see `assets/piano/ATTRIBUTION.txt`). The synth is only a fallback.
- **Hook lab**: a lyric line's syllables become a rhythm, the key turns degrees into numbers, and four takes are
  offered on different contours and rhythm skeletons — keep one and it plays over the progression.
- **Melody scratchpad**: record over the loop with a s d f g h j k (one per scale degree), quantised to 1/8, played back with the progression and exported as its own track.
- **The roll**: a falling-note view of whatever is playing — a chord, a scale, or a file from the pack — onto the
  twelve numbers, with the keys lit while each note sounds. Written from scratch after Orfeo's idea, not from its code
  (see [CLEAN-ROOM.md](CLEAN-ROOM.md)).
- **Prompter and timing**: current/next chord in numbers, time signature, tap tempo, count-in and a bar-range loop.
- **Voicings**: inversions, drop-2, drop-3, shell and quartal from the inspector, each playable.
- **Rhythm styles**: block chords, pop, ballad or drive — a generated kit, bass line and comping, with a fill every fourth bar, played live and exported as separate tracks (drums on channel 10).
- **Charts**: paste a lead-sheet chart with sections and `%` repeats; it becomes sections of bars and plays as a song.
- **Progression editing**: move, duplicate, remove, borrow (iv, bVI, bVII, bIII, bII), add a bass, and export as many tracks as you have; kept in the browser.

## The agent

The ACRYL chat can drive it, and what it does shows on the page at once: `composer_sketch`, `composer_set_progression` and
`composer_apply_mood` write to the `composer.command` state cell, which the open page watches — so *"make me something
sad in F#"* sets the mode, the tempo and the progression and plays it. It can also answer `composer_key`,
`composer_identify`, `composer_keys`, `composer_scales_for`, `composer_chord`, `pack_status` and `pack_find`, or write a
plugin of its own.

## The chord pack

The pack is not bundled (it is licensed content). Point the app at the folder once:

- the `ACRYL_COMPOSER_PACK` environment variable, or
- `POST /pack/root` with `{ "root": "/path/to/unison_midi_chordpack" }`, which is remembered in the app's home, or
- the **Settings** page in the app.

Without it the rest of the app still works; the pack panel says so.

## Documentation

[docs/index.html](docs/index.html) is a portal with every function, a sidebar and fuzzy search. The app serves it at
`/docs`, and the registry serves it beside the app at `/registry/blends/acrylblends.composer/docs/`.

## Run it

```sh
npm install
npm run dev     # the ACRYL frame at its printed URL, the app under /app, the agent on the right
npm start       # the app alone, at /
npm test        # 46 tests
npm run check   # type-check
npm run lock    # rewrite blend.lock.json (the app's lock)
```

Data lives in `~/.acryl/apps/<id>/data/`. Node 22.19 or newer, no build step (TypeScript is run directly).

## Licence

MIT. `tonal` (MIT) reads chord symbols; `@tonejs/midi` (MIT) reads and writes MIDI. The app's MIDI playback and its
MIDI export are its own code.
