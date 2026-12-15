# ACRYLDAW Constitution

This constitution governs every spec, plan, task, design and plugin written in this repository. It is the policy Spec Kit reads. If a later document conflicts with this file, this file wins until it is deliberately amended.

## Core principles

### I. A Blend, not an app with plugins bolted on

`blend.yaml` is the app. Every feature is a Cordis plugin in `plugins/<name>/` with a row there; nothing is wired into `src/app.ts`, `src/routes.ts` or the frame. A row can be switched off without touching code, and removing a plugin must leave the app running.

### II. The engine owns the state; the page owns the view

Projects, tracks, the queue and the model processes live in `backend/` (the engine). The browser renders them and never invents a second source of truth. Anything that must survive a restart is an engine record, not a Vue store. The engine stays usable without a browser (its API is the contract), and the page must say clearly when the engine is not there.

### III. The frame is the agent's home

The agent lives in the ACRYL frame: its chat, its model, its side panels. The app gives it tools (`defineTool` on DSH's `tools`) and the door; it does not grow a second agent UI inside the page. A tool answers in JSON a model can read and a person can check, and every tool that writes says what it changed.

### IV. Local first, and honest about it

Models, audio and projects never leave the machine. No feature may require a cloud account to do the thing it is for. When something is missing — an engine, weights, a GPU — the interface says what is missing and offers the one action that fixes it; it does not fail silently or pretend.

### V. Every action has a target, and sound is the feedback

A person or an agent acts on a selection (a clip, a lane, a section, a range), and the result is audible immediately (audition, solo, play). AI actions are not fire-and-forget: the result lands somewhere visible, undoable and named.

### VI. Small, shippable slices

A milestone is a folder of specs; a task is something one person can finish and prove. Ship to `main` when tests and the type check pass. No task is done without its acceptance scenario demonstrated.

## Engineering laws

- Node 22.19+, TypeScript with erasable syntax (no enums, no parameter properties), no build step for the app; the Vue interface is built by `frontend/`.
- `npm test` (node:test) and `npm run check` (tsc) pass before a push to `main`.
- A test names the behaviour it protects. A failing test is fixed at the cause, never by weakening the test.
- The engine's API is versioned by use: add fields, don't repurpose them; the page tolerates an older backend.
- No `any` in new code; a boundary with the engine is typed by a small interface.
- Comments say why, not what; a comment that repeats the code is deleted.
- A UI change ships with a way to see it (a screenshot in `docs/screenshots`, a scenario in the spec).

## Product laws

- **Learn by example.** A person emerges into the studio by example, not by learning controls: templates that play, a tour that demonstrates, depth behind one "More". Reading the docs is the fallback, never the first step. Write mode holds at most seven controls at rest; a control that cannot earn its place moves to Mix, to More, or out.
- The number system 1–12 is not used here; the studio speaks in notes, seconds, bars and BPM, and every screen that shows a number says its unit.
- Destructive actions (delete a project, empty the trash, stop an engine) ask once and are undoable where the engine can.
- The transport is the same in every view: space plays, escape stops, and the playhead never jumps without a reason.
- The studio is dark by default, readable at 1440×900, and usable with a keyboard.

## Amendments

Change this file in a commit of its own, say what changed and why, and re-read the open milestones against it.
