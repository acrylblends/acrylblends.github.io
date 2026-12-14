/* The falling-note roll, as pure arithmetic: no DOM, no audio, so it can be tested.
 *
 * A note is `{ lane, start, duration }`: `lane` is 0–11 (the pitch class, C = 0), `start` and `duration`
 * in seconds from the moment the roll began. The roll shows a window of seconds ahead; the playhead is the
 * line at the bottom, so a note reaches the line exactly when it sounds.
 */

export const SLOTS = 12
/** How many seconds of music the roll shows at once. */
export const WINDOW_SECONDS = 4

/** The lane of a MIDI note or a pitch class number (1–12): 0–11, C = 0. */
export function laneOf(pitch) {
  return (((Number(pitch) % 12) + 12) % 12) | 0
}

/** The vertical centre of a lane, in CSS pixels. */
export function laneCenter(lane, width, slots = SLOTS) {
  return ((lane + 0.5) * width) / slots
}

/** The width of one lane, in CSS pixels. */
export function laneWidth(width, slots = SLOTS) {
  return width / slots
}

/** Where a moment sits on the roll: the playhead at the bottom (`now`), the future above it. */
export function yForTime(time, now, height, windowSeconds = WINDOW_SECONDS) {
  const ahead = (time - now) / windowSeconds
  return height - ahead * height
}

/** The notes that are worth drawing: still sounding, or starting inside the window. */
export function visible(items, now, windowSeconds = WINDOW_SECONDS) {
  return items.filter((item) => item.start + item.duration > now && item.start <= now + windowSeconds)
}

/** The bars to draw, in CSS pixels: `{ lane, x, y, width, height, sounding }`. */
export function barsFor(items, now, width, height, windowSeconds = WINDOW_SECONDS, slots = SLOTS) {
  const lane = laneWidth(width, slots)
  const out = []
  for (const item of visible(items, now, windowSeconds)) {
    const top = yForTime(Math.min(item.start + item.duration, now + windowSeconds), now, height, windowSeconds)
    const bottom = yForTime(Math.max(item.start, now), now, height, windowSeconds)
    const y = Math.max(0, Math.min(top, bottom))
    const h = Math.max(4, Math.abs(bottom - top))
    out.push({
      lane: item.lane,
      x: laneCenter(item.lane, width, slots) - lane * 0.35,
      y,
      width: lane * 0.7,
      height: Math.min(h, height - y),
      sounding: item.start <= now && item.start + item.duration > now,
    })
  }
  return out
}

/** The lanes sounding at `now`, as a Set — what the keys under the roll light up. */
export function soundingLanes(items, now) {
  const lanes = new Set()
  for (const item of items) if (item.start <= now && item.start + item.duration > now) lanes.add(item.lane)
  return lanes
}

/** The moment the last note ends; the roll stops after it. */
export function endsAt(items) {
  let end = 0
  for (const item of items) end = Math.max(end, item.start + item.duration)
  return end
}

/** MIDI notes (`{ midi, time, duration }`) as roll items, all shifted so the first one starts at 0. */
export function fromMidiNotes(notes) {
  if (notes.length === 0) return []
  const first = Math.min(...notes.map((note) => note.time))
  return notes.map((note) => ({
    lane: laneOf(note.midi),
    start: Math.max(0, note.time - first),
    duration: Math.max(0.05, note.duration),
  }))
}

/** Pitch-class numbers (1–12) struck together, as roll items. */
export function fromNumbers(numbers, duration = 1.1) {
  return numbers.map((number) => ({ lane: laneOf(number - 1), start: 0, duration }))
}

/** Pitch-class numbers played one after another, as roll items — a scale. */
export function fromSequence(numbers, step = 0.22, duration = 0.3) {
  return numbers.map((number, index) => ({ lane: laneOf(number - 1), start: index * step, duration }))
}

/** The same number, moved by semitones, still 1–12. Transposition is addition, which is the point. */
export function transposeNumber(number, semitones) {
  return ((((number - 1 + semitones) % 12) + 12) % 12) + 1
}

/** A set of numbers moved by semitones. */
export function transposeNumbers(numbers, semitones) {
  return numbers.map((number) => transposeNumber(number, semitones))
}

/** Roll items moved by semitones: the lanes shift, the times do not. */
export function shiftItems(items, semitones) {
  return items.map((item) => ({ ...item, lane: laneOf(item.lane + semitones) }))
}

/** Roll items played at `rate` times the speed (2 = twice as fast). */
export function rateItems(items, rate) {
  const factor = rate > 0 ? rate : 1
  return items.map((item) => ({ ...item, start: item.start / factor, duration: item.duration / factor }))
}
