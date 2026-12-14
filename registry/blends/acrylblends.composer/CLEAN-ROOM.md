# Clean room: what was taken from Orfeo, and what was not

Orfeo (<https://github.com/Squarebow/Orfeo>) is GPL-3.0. We wanted the *idea* of its screen — notes falling onto a
lit keyboard, with the chord named as it sounds — without inheriting its licence. This note records the boundary, so
the provenance of our code is auditable.

## What was used as input

**Observable behaviour only**, as any user sees it:

- the project's public README and its screenshots, which describe a falling-note piano roll over a 61/73/88-key
  keyboard, keys lit in track colours, and a live chord name during playback;
- the general convention of a piano roll, which predates Orfeo by decades.

## What was not used

- **No source file of Orfeo was read**, cloned, vendored or linked. `grep -ri orfeo` over this repository finds this
  document and nothing else.
- No asset, stylesheet, font, sample, icon or translation was copied.
- No build configuration, no Tauri shell, no Rust, no data format.

## What we wrote

`plugins/composer/roll.js` is original work with its own contract, in our own notation:

| Ours | Orfeo's idea it answers |
| --- | --- |
| `RollItem { lane, start, duration }`, `laneOf()` | a note has a pitch and a time |
| `barsFor()`, `yForTime()` | notes fall toward a playhead |
| `soundingLanes()` + the 12-number key strip | keys light while a note sounds |
| `fromNumbers()`, `fromSequence()`, `fromMidiNotes()` | chords, scales and files all play the same way |

The lane is a pitch class 0–11, drawn as the app's own `1–12` with sharps only. There is no octave axis, no track
colouring, and no second notation: it is our shape, not a reimplementation of theirs.

## If we ever do want Orfeo's code

That is a licensing decision, not a technical one: the app would become GPL-3.0, and its `blend.yaml`, README,
registry entry and any generated plugins would have to say so. Until then this file is the record that we did not.
