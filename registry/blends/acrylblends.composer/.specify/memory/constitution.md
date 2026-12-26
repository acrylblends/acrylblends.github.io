# ACRYL Composer Constitution

The non-negotiables. They are short on purpose: every one of them has a proof we can run.

## I. A feature is a plugin

Every capability is a folder under `plugins/` with an `index.ts` exporting `name`, `inject`, `apply(ctx)`, plus its
row in `blend.yaml`. Nothing is wired into `src/`. A feature that cannot be switched off in Settings > Plugins is not
finished.

## II. Numbers are the source of truth

Pitches are integers: `1 = C` … `12 = B`, sharps only, no flats, no enharmonic aliases. Letter names are a gloss that
may be shown beside the numbers and must never be the stored form. Transposition is addition; an interval is a
subtraction. A feature that needs flats internally stores numbers and converts at the edge.

## III. Tests are the proof

Pure logic (theory, parsing, generation, arrangement) lives in a module with no DOM and gets `node:test` coverage of
its contract, including the odd cases. Anything a person sees gets a screenshot; anything they interact with gets a
scripted check. A task closes when its proof passes, not when the code compiles.

## IV. One document, many views

The working state — key, mode, sections, melody, style, tempo — is one persisted object. A screen is a view over it.
Switching screens must never lose an edit and must never stop playback. Duplicated state is a defect.

## V. A feature ships with its documentation

A user-visible change adds or updates a section in `docs/index.html` and a screenshot in `docs/`, and its release notes
name it. Docs that describe an older shell are a bug.

## VI. Releases are aligned

A release touches five places in one commit range: `blend.yaml` (`version`, `id: acrylblends.composer`,
`visibility: public`), `package.json`, `blend.lock.json`, the registry entry, and a `vX.Y.Z` tag. The registry is what
boxes and desktop copies update from; the tag is what repository-sourced copies update from.

## VII. The agent is a first-class operator

Anything a person can do to the working document, the agent can do through a typed tool: `composer.command` is the
channel, and every command is documented with its shape. A feature that only exists in the UI is half-built.
