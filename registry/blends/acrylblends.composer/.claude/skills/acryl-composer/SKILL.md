---
name: acryl-composer
description: Use when working in the ACRYL Composer app, or when a question is about keys, chords, scales, modes or the Unison MIDI chord pack. Explains the app's 1-12 chromatic number system (C = 1, sharps only) and the tools that answer with it.
---

# ACRYL Composer

A harmony workstation whose notation is integers, not note names.

## The number system (do not translate it into letter names)

- `1 = C`, `2 = C#`, `3 = D`, `4 = D#`, `5 = E`, `6 = F`, `7 = F#`, `8 = G`, `9 = G#`, `10 = A`, `11 = A#`, `12 = B`.
- **Sharps only.** `Bb` is `11`, `Eb` is `4`, `Ab` is `9`. Never write a flat except to quote a chord symbol.
- An interval is a subtraction: from `8` to `3` is `7` semitones (a fifth up), whatever direction you say it in.
- A chord is a set relative to its root: a dominant seventh is always `1 5 8 11` from its root.
- A mode is a rotation of a parent scale: `1` Dorian belongs to `11` major (A# / Bb major).
- A scale written out from a root is `1 3 5 6 8 10 12 13` (major) — `13` is the octave, not a new pitch.

## Tools

- `composer_key { root, mode?, scaleId? }` — the scale, its parent, the diatonic triads and sevenths with Roman
  numerals and numbers, and the seven modes on that root.
- `composer_scales_for { numbers, root? }` — which scales contain a chord ("what can I play over it").
- `composer_chord { symbol }` — a chord symbol into numbers.
- `pack_status {}` — whether the Unison pack is indexed and where.
- `pack_find { key?, degree?, numbers?, has?, q?, transposeTo? }` — shapes in the pack, optionally moved to another key.

## The app

- `plugins/harmony` — the engine and `ctx.harmony`; `/harmony/*` JSON.
- `plugins/pack` — the Unison pack indexed by content; `/pack/*` JSON; the folder is chosen with `POST /pack/root`.
- `plugins/composer` — the page at `/composer` (plain HTML/CSS/JS, no build step) and the home widget.
- `plugins/composer-tools` — the five tools above.

A feature is a plugin: `plugins/<name>/index.ts` exporting `name`, `inject`, `apply(ctx)`, plus its row in
`blend.yaml`. Never wire a feature into `src/`.

## Rules of thumb

- Answer in numbers first, and give the letter name only as a gloss: "`8 12 3` (G major)".
- The pack's file names are hints: read the entries the index returns, which were derived from the files themselves.
- The pack is licensed content and is not bundled; without a folder the rest of the app still works.
