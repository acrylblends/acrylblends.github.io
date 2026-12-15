/**
 * The tour: a handful of steps, each pointing at one control and saying one sentence. The budget is the point —
 * seven controls at rest means the tour can cover all of them, so a person learns the tool by doing, not by reading
 * a manual. Add a step only when you remove one.
 */
export const TOUR = [
  { target: 'wheel', text: 'Pick a key here. The circle, the chords and the modes all follow it.' },
  { target: 'chords', text: 'These are that key\'s chords, in numbers. Press ▶ to hear one, + to keep it.' },
  { target: 'progression', text: 'What you keep lands here, in the order you kept it.' },
  { target: 'play-prog', text: 'Press play. The prompter above the roll names what is sounding.' },
  { target: 'export-prog', text: 'Export is a real MIDI file — the chords, the bass, the melody and the drums.' },
]

/** The controls a person sees at rest: the budget. */
export const BUDGET = 7

export function budgetHolds(primaryControls) {
  return primaryControls.length <= BUDGET
}
