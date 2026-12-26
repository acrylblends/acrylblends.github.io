# Feature Specification: Melody creation, beyond the hook lab

**Feature Directory**: `specs/003-melody/`
**Status**: Active
**Authority**: `specs/001/.../constitution.md`, the Hook lab (0.7.0), the ideas list of 2026-12-17
**Input**: the owner's question "is there anything for melody creation?" and the list of open-source melody generators
(Melrōse, hook-gen, Meldy, Melodizer, melody_mate, midi-sketch, GenerativeMIDI, Komposair, …), none of which we use.

## Objective

The app already has one melody tool — the Hook lab: a lyric line's syllables become a rhythm, the key turns degrees into
numbers, four contours are offered, every take is deterministic. It is a good first step and it stops there.

This milestone takes the best ideas from the open-source landscape, **re-implemented in numbers, clean-room** — no code
from any of those projects is used, and each licence would be checked before any code were ever looked at. The measure
is what a composer can do, not what we borrowed.

## What exists, what is missing

| Already there | Missing (the list's ideas) |
|---|---|
| lyric → rhythm, contour, seeded takes (`hooks.js`) | **groove-locked hooks** — melody on the onsets of a rhythm pattern (hook-gen) |
| mood → key + scale + style | **mood → contour, register, tempo** (Meldy's valence/arousal plane) |
| chords per note, thirds/sixths/tenths (0.25.0) | **motif development** — repeat, transpose, invert, retrograde, sequence across sections (midi-sketch) |
| note patterns over a chart (0.30.0) | **probabilistic steps** and a variation each pass (Melodizer) |
| deterministic takes | **Markov melody** learned from the hook itself (GenerativeMIDI) |
| Hook lab needs a lyric | **"Write melody" over the progression**, no lyric, with a Safe→Bold dial and 2/4/8 bars (ACE Music) |

## In scope

- T075–T080 in `tasks.md`, in that order, each a release.
- The Safe→Bold dial maps to a material rule: chord tones only → scale only → free, with tensions in scale.
- Groove-locked hooks read the same rhythm pattern grid the Rhythm patterns panel edits.
- Motif development is pure and operates on a take (numbers), so it survives a key change.

## Out of scope

- Using, vendoring or adapting any code from the listed projects.
- Audio → melody (source separation; separate milestone).
- Lyrics generation: the lyric is an input, not the app's output.

## Acceptance

Every task closed with tests, a UI, a docs section and a screenshot; the Hook lab keeps its current behaviour; a take
that is groove-locked, developed into a motif, or Markov-generated can be kept into the progression and exported.
