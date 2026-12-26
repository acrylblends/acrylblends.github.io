# Research: where the UX stands, and what the reference apps do

Evidence for `spec.md`. Written 2026-12-15, after 0.9.0.

## 1. What the shell looks like today

Five screens behind a hash router, one fixed transport, a 196 px rail. Measured on a 1440×900 window:

| Observation | Consequence |
|---|---|
| The roll is 170 px tall plus the twelve keys, ~40% of the first screen, and empty until something plays | the first screen is mostly empty space; a newcomer sees a keyboard and nothing to press |
| The transport carries nine controls (play, stop, style, loop, metronome, BPM, tempo, transpose, plus the agent bubble) | it reads as a settings bar, not as a transport; play/stop are the only things used every minute |
| Key, mode, scale are chosen on Compose, but Identify, Hook and Chart all depend on them | the dependency is invisible off Compose |
| Screen changes keep playback but not the *edit* (Chart text, Hook takes) | switching to Pack and back loses a chart |
| The inspector is the chord table | it lists all seven chords; it never shows the one you are working on |

## 2. What the Tonal.js apps do that we do not

Taken from the app list the owner supplied (chord-finder, voicings, reharmonizer, walking-bass, note-patterns, rhythm-patterns, scale-harmonizer, scale-families, chart-reader, song-roadmap, key-explorer, scale-chords):

- **Voicings are first-class.** For a chord they show inversions, drop-2/drop-3, open and shell voicings on a keyboard, with the notes lit. We show one block chord.
- **Reharmonization is one click.** A bar offers substitutions with the function distance named. We offer borrowed chords only, from a fixed row.
- **The chart is the workspace.** Their chart reader treats the lead sheet as the object being edited; we treat a textarea as input and the roadmap as read-only output.
- **Patterns are parameters.** Note patterns and rhythm patterns are small generators with visible parameters. Our styles are four fixed bars.
- **Key/scale exploration is spatial.** Their key explorer and scale families let you move through related scales; ours is a table.

## 3. What the user said, in their words

- "all you implemented is chords combo and shitty MIDI sound … we are far away from tonalJS features"
- "this project is more complex and needs proper tickets/planning setup / design mockups"
- "it's not [a] 1 page app … use all the spaces you need"
- "add screenshot of that always"

## 4. Method for the walkthrough we owe

Five people, a clean profile, one task: *"I have a lyric line and a mood; make me a 8-bar sketch in F# and export it."* Record where they hesitate; a task is a P0 only if it blocks that path. The script lives in `acceptance/`.
