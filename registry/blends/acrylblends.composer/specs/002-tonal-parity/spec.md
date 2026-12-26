# Feature Specification: Tonal.js parity

**Feature Directory**: `specs/002-tonal-parity/`
**Status**: Active
**Authority**: `specs/001-.../constitution.md`, the Tonal apps index (https://tonaljs.github.io/tonal/apps/)
**Input**: the twelve apps of the Tonal collection and the audit of 2026-12-16 in `specs/001-.../tasks.md`.

## Objective

Recover every capability the reference collection offers, expressed in the twelve-number system (1 = C … 12 = B,
sharps only). The measure is parity of capability, not of code: a Tonal app is adopted when the composer can do the
same musical work, from the UI and from the agent, in numbers.

## Status of the twelve apps

| App | State | Task |
|---|---|---|
| Chord finder | adopted (Identify, both directions) | — |
| Scale chords | adopted — 92 scales, thirds/fourths/seconds, sizes 3–5 | — |
| Key explorer | adopted — four key types, secondary dominants with their ii, substitutes, chord scales | — |
| Chart reader | adopted — repeats, endings, D.S./Coda, per-symbol analysis | — |
| Scale families | adopted — nine families, 63 modes side by side, chord-fit filter | — |
| Scale harmonizer | adopted — chords per note, thirds/sixths/tenths, consonance | — |
| Voicings | adopted — rootless, So What, tensions, voice leading across the progression | — |
| Rhythm patterns | adopted — Euclidean, claves, metrics, meters | — |
| Note patterns | adopted — arpeggio orders, index cells, register, through a chart | — |
| Walking bass | adopted — root/third/fifth/approach line | — |
| Reharmonizer | adopted — per-chord alternatives and chart-level audition | — |
| Song roadmap | adopted — key areas over time, pivots, numerals, named progressions | — |

**Adopted: 12 / 12.** Partial: 0. Missing: 0 apps, but their depth is the work.

## In scope

- Each row above, with the proof named in `tasks.md`.
- The catalogue of scales (T063) is a prerequisite for T064, T067 and T068.
- The chart reader's repeats and endings (T065) are a prerequisite for T071 and T074.

## Out of scope

- Code or data copied from Tonal (the MIT package may be consulted; nothing is vendored).
- Audio → chords (a separate milestone).
- A DAW: mixing, automation, multiple songs at once.

## Acceptance

Every task in `tasks.md` closed with its proof; the docs have a section and a screenshot per adopted app; the parity
table above shows 12 adopted.
