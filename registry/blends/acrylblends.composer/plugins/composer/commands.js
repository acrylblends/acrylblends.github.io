/* The command palette: every action worth a keystroke, in one table, so the palette, the shortcuts and the tests all
 * read the same list. A command's `run` is performed by the page; the table itself is pure data.
 */

export const COMMANDS = [
  { id: 'screen:compose', label: 'Go to Compose', group: 'Screens', keys: ['1'], run: () => 'screen:compose', hint: 'wheel, key, progression, roll' },
  { id: 'screen:identify', label: 'Go to Identify', group: 'Screens', keys: ['2'], run: () => 'screen:identify', hint: 'chord and key, plus the key explorer' },
  { id: 'screen:hook', label: 'Go to Hook', group: 'Screens', keys: ['3'], run: () => 'screen:hook', hint: 'lyric, takes, harmonise, develop' },
  { id: 'screen:chart', label: 'Go to Chart', group: 'Screens', keys: ['4'], run: () => 'screen:chart', hint: 'charts, roadmap, analysis, reharmonize' },
  { id: 'screen:pack', label: 'Go to Pack', group: 'Screens', keys: ['5'], run: () => 'screen:pack', hint: 'the Unison chord pack' },
  { id: 'transport:play', label: 'Play', group: 'Transport', keys: ['space'], run: () => 'transport:play', hint: 'play the progression' },
  { id: 'transport:stop', label: 'Stop', group: 'Transport', keys: [], run: () => 'transport:stop', hint: 'stop everything' },
  { id: 'toggle:loop', label: 'Toggle loop', group: 'Transport', keys: [], run: () => 'toggle:loop', hint: 'repeat the progression or the loop bars' },
  { id: 'toggle:metronome', label: 'Toggle metronome', group: 'Transport', keys: [], run: () => 'toggle:metronome', hint: 'a click on every beat' },
  { id: 'toggle:focus', label: 'Toggle focus mode', group: 'View', keys: [], run: () => 'toggle:focus', hint: 'the roll takes the room' },
  { id: 'action:write-melody', label: 'Write melody over the progression', group: 'Actions', keys: [], run: () => 'action:write-melody', hint: 'no lyric: chords to melody' },
  { id: 'action:export', label: 'Export MIDI', group: 'Actions', keys: [], run: () => 'action:export', hint: 'a real .mid from what you hear' },
  { id: 'action:tour', label: 'Show me (tour)', group: 'Help', keys: [], run: () => 'action:tour', hint: 'walk the seven controls' },
]

/** Commands whose label, hint or group contains every word of the query, in the table's order. */
export function filterCommands(query, commands = COMMANDS) {
  const words = String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...commands]
  return commands.filter((command) => {
    const hay = `${command.label} ${command.group} ${command.hint ?? ''}`.toLowerCase()
    return words.every((word) => hay.includes(word))
  })
}

/** The command bound to a key, for the shortcuts that run without opening the palette. */
export function commandForKey(key, commands = COMMANDS) {
  return commands.find((command) => command.keys.includes(key)) ?? null
}
