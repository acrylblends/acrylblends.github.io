# Plan: Composer UX refactor and debt

**Spec**: `spec.md` · **Design**: `design/index.html` · **Tasks**: `tasks.md`

## Current state (0.9.0)

Five screens — Compose, Identify, Hook, Chart, Pack — behind a hash router, one fixed transport, a sampled piano, a chart parser, the Unison pack, the agent channel (`composer.command`). 87 tests, no e2e.

## The shape of the refactor

The shell is right; the *within-screen* model is the thing to fix. Four moves, in order:

1. **One document, many views.** Today each screen holds its own draft (the Compose progression, the Chart text, the Hook takes). Introduce a document — `{ key, mode, sections, melody, style, bpm }` — in one place, persisted, and let each screen be a view over it. This kills "my progression vanished when I switched screens" and makes the agent's commands predictable.
2. **Global vs local chrome.** The transport is global (already). The key/mode/tempo become a global "context bar" above the screens, because every screen interprets them. Screen-local controls stay in the screen.
3. **Focus mode.** Compose's roll takes ~40% of the viewport when it is idle. A focus toggle collapses the wheel and key tables to a rail and gives the roll the space; the same state persists per user.
4. **Inspector.** A right rail that shows what is selected: a chord's numbers, its function in the key, its voicings, the alternatives (borrowed, secondary dominant). This is where the Tonal.js "voicings" and "reharmonizer" ideas land without new screens.

## Phases

| Phase | Work | Proof |
|---|---|---|
| P0 | Document model + persistence; context bar; focus mode; inspector rail (read-only) | unit tests on the model, screenshots of the three states, a reload test |
| P1 | Inspector actions (revoice, substitute, borrow); keyboard palette (`/`, `space`, `1-5`, `esc`) | keyboard test, screenshots |
| P2 | Chart editing (edit a bar in place, insert/delete, hear it); drag a chord from the pack onto a bar | interaction test, screenshot |
| P3 | Walking bass and voicings in the transport's style menu; scale harmonizer for the hook | tests per generator, docs section |
| P4 | Refresh demo (MP4 + GIF) and store screenshots to the current shell | published assets |

## Technical approach

- **Document model** (`plugins/composer/document.js`): pure; `empty()`, `setSection()`, `addChord()`, `serialize()`/`parse()`; persisted to `localStorage` under one key, versioned.
- **Context bar**: a small component in the shell; reads the document, writes through the same actions the screens use.
- **Focus mode**: a CSS class on `.shell` plus a persisted flag; no layout JS.
- **Inspector**: renders from the selected chord + `ctx.harmony` answers (`/harmony/identify`, `/harmony/scales-for`, `/harmony/pivot`); actions call the storage layer.
- **Keyboard**: one keydown handler that ignores typing targets; palette is a dialog listing commands (screens, transport, generate, export).
- **Tests**: the model and the palette's command table are pure and tested; the UI gets a Playwright script under `acceptance/`.

## Risks and mitigations

- *State divergence* while both the old per-screen state and the document exist → migrate screen state into the document in one commit, delete the old fields the same day.
- *Audio pressure* from previews → one preview at a time, debounce 150 ms.
- *Screenshot refreshes* are expensive; batch them into the release checklist instead of per-commit.

## Definition of done

`tasks.md` P0–P1 closed; `acceptance/walkthrough.md` passes on a clean profile; docs updated with the new chrome; 0.10.0 published with refreshed screens.
