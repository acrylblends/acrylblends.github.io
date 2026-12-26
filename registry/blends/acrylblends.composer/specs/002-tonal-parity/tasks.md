# Tasks: Tonal.js parity

The full descriptions live in `specs/001-composer-refactor-improvements-and-tech-debt/tasks.md`; this is the
milestone view. Proofs are unchanged.

## Adopted

- [x] **T072** Walking bass — root, third, fifth and a chromatic approach; a tick in the transport.
- [x] **T020** Chord finder — identify both directions (numbers ↔ chord); inversion cycling still open.

## Partial, in dependency order

- [x] **T063** Scale chords: any of 92 scales, triads/sevenths/quartal/second stacks, filter by type. *Proof: table test; screenshot.*
- [x] **T064** Key explorer: secondary and substitute dominants with their ii, chord scales, major + three minors. *Proof: tests on C major and A harmonic minor.*
- [x] **T067** Scale families side by side, and which modes fit a chord. *Proof: tests over major/harmonic minor.*
- [x] **T070** Rhythm patterns: claves and the remaining metrics. *Proof: tests for the metrics; screenshot rhythms.png.*
- [x] **T068** Harmonies in thirds, sixths and tenths under a melody. *Proof: interval tests; screenshot.*
- [x] **T069** Progression voicings: voice leading, tensions, rootless, So What, spread. *Proof: no voice moves more than a fifth; screenshot.*
- [x] **T073** Chart-level reharmonization heard in sequence, melody following. *Proof: ii–V–I and modal tune tests.*
- [x] **T065** Chart repeats `|: :|`, numbered endings, D.S., To Coda and Fine. *Proof: playback order asserted; screenshot endings.png.*
- [x] **T066** Chart analysis: notes, family, complexity and numeral per symbol. *Proof: table on the standard chart.*
- [x] **T074** Song roadmap: iReal playlists, key areas over time, pivots, named progressions. *Proof: two playlists; screenshot.*
- [x] **T071** Note patterns: arpeggios and cells through a chart. *Proof: 8 bars asserted; screenshot.*

## Stages — one release per point

Each stage is one task, one release, one tag. A stage is done only when its tests pass, its docs section and
screenshot are in the portal (enforced by the docs test), the task is ticked here and in 001, and the registry lists
the version. The order is the dependency order.

| Stage | Task | Release | State |
|---|---|---|---|
| 1 | T063 scale chords — 92 scales, thirds/fourths/seconds | **0.20.0** | done |
| 2 | T064 key explorer — secondary dominants, their ii, chord scales, four key types | **0.21.0** | done |
| 3 | T067 scale families — nine families, 63 modes, chord filter | **0.22.0** | done |
| 4 | T065 chart reader depth — numbered endings, D.S. al Coda | **0.23.0** | done |
| 5 | T070 rhythm patterns remainder — claves, metrics | **0.24.0** | done |
| 6 | T068 interval harmonies — thirds, sixths, tenths | **0.25.0** | done |
| 7 | T069 progression voicings — voice leading, tensions | **0.26.0** | done |
| 8 | T073 chart-level reharmonizer — heard in sequence, melody follows | 0.27.0 | queued |
| 6 | T066 chart analysis — notes, family, complexity, numeral | 0.28.0 | queued |
| 9 | T074 song roadmap — playlists, key areas, pivots | 0.29.0 | queued |
| 10 | T071 note patterns through a chart | 0.30.0 | queued |
| 11 | Final audit — 12/12 adopted, demo and screenshots refreshed | 0.31.0 | queued |

Releases 0.17.1–0.19.0 were the stage-zero groundwork (catalogue, stacks, docs sync, pivot chords, chart repeats).

## Done in 001 (carried)

T005b search · T006 inspector · T010 chart bar editing · T013 voicings · T014 alternatives · T016 per-note
harmonisation · T037–T039 timing · T041 loop · T042 prompter · T046 tracks · T047 mixer first cut · T048
instruments · T070 Euclidean generator · T072 walking bass · T065 repeats.
