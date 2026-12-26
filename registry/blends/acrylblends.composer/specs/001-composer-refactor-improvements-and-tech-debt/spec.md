# Feature Specification: Composer UX refactor, improvements and tech debt

**Feature Directory**: `specs/001-composer-refactor-improvements-and-tech-debt/`
**Status**: Active (standing ledger — cyclic)
**Authority**: `AGENTS.md`, `.specify/memory/constitution.md`, the app's `docs/`, and the release notes in `README.md`
**Input**: the shipped history of 0.1.0 → 0.9.0 and the review of 2026-12-15 (what the tool looks like after five screens, what still feels like a one-page app, and what the Tonal.js apps do that we do not).

## Objective

ACRYL Composer grew from one page into a real tool in nine releases. That speed left two kinds of debt:

1. **UX debt.** The shell has five screens now, but the interaction model inside them is still the first version: one transport for everything, no focus mode, no inspector, no keyboard-first path, a roll that takes a third of the screen when it is idle, and a chart screen that cannot edit a bar.
2. **Product debt.** The Tonal.js apps that inspired this work do voicings, reharmonization, walking bass, scale harmonization and note patterns; we do chords, scales, keys, moods, styles, hooks and charts, and stop there.

This milestone is the home for both: a durable, prioritized ledger, with the UX work specified against mockups in `design/`.

## Who benefits and why

- **A composer with an idea** gets from a thought to a playable sketch in fewer gestures, and can stay on one screen while doing it.
- **A returning user** finds the same transport, the same numbers, and no lost state between screens.
- **Maintainers/agents** get one place to file UX and debt items, with acceptance proof per item.

## In scope

- Information architecture: what belongs on which screen, what is global (transport, key, tempo) versus local (a screen's draft).
- A focus/performance mode for the Compose screen (roll big, panels collapsed).
- A keyboard-first path: command palette, shortcuts for transport and screens.
- An inspector for the selected chord/bar (voicing, function, alternatives).
- Chart editing: click a bar, change its chords, insert/delete bars, and hear the change.
- Persistence of the working document (progression, chart, melody) across reloads and screens.
- Refresh of the demo and the store screenshots to the current shell.

## Out of scope (this milestone)

- Audio-to-chords (needs source separation and a model; separate milestone).
- A full DAW (recording, mixing, automation).
- Multi-user collaboration.

## Success

- A first-time user can go idea → key → progression → play → export without reading the docs, measured by a five-person walkthrough.
- Screen switches never stop playback and never lose an edit.
- Every item in `tasks.md` closes with a proof (a test, a screenshot, or a recorded walkthrough), not an opinion.
- The store page and the docs show the current shell, not 0.6.0's layout.

## Risks

- **The shell is young.** Adding a focus mode and a palette on top of a five-week-old shell can regress what works; each change ships behind a screenshot and a keyboard test.
- **The piano is 2 MB of samples.** Any UX that previews many chords at once multiplies the pressure on the audio graph; previews are one at a time.
- **Number notation is polarizing.** The UI must keep the letter-name gloss beside the numbers, or a visitor bounces.

## Acceptance

The milestone is accepted when `tasks.md` has no open P0 item, the walkthrough script in `acceptance/` passes on a clean profile, and the store page shows 0.10.0 with the refreshed screens.
