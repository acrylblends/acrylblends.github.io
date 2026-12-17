/**
 * The render budget, the part a CI machine can measure without an audio device: what the editor does *before* the
 * audio thread renders — scheduling a 60-second synthetic project of 30 lanes and 3000 notes — and the byte encoding
 * of a 60-second stereo mix, which is the CPU work of an export. The Web Audio render itself runs on the audio thread
 * and is not measurable here; these two are the JS side of the same export.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scheduleClips } from '../frontend/src/audio/scheduleClips.ts'
import { encodeWavBytes } from '../frontend/src/audio/wavBytes.ts'

const SAMPLE_RATE = 48000
const SECONDS = 60

function syntheticProject() {
  const lanes = Array.from({ length: 30 }, (_, lane) => ({
    clips: Array.from({ length: 4 }, (_, clip) => {
      const notes = Array.from({ length: 25 }, (_, i) => ({ note: 48 + ((lane + i * 7) % 36), startSec: i * 0.6, durationSec: 0.5, velocity: 0.7, channel: 1 }))
      return { type: 'midi' as const, timelineStart: clip * 15, trimStart: 0, trimEnd: 15, notes }
    }),
  }))
  return { bpm: 120, lanes }
}

test('a 60-second 30-lane project schedules and its mix encodes within the budget', () => {
  const project = syntheticProject()
  const started = performance.now()
  let scheduled = 0
  for (let repeat = 0; repeat < 10; repeat++) scheduled = scheduleClips(project, new Map()).length
  const scheduleMs = performance.now() - started
  assert.equal(scheduled, 120, '30 lanes x 4 clips')

  const channels = [new Float32Array(SAMPLE_RATE * SECONDS), new Float32Array(SAMPLE_RATE * SECONDS)]
  const encodeStarted = performance.now()
  const bytes = encodeWavBytes(channels, SAMPLE_RATE)
  const encodeMs = performance.now() - encodeStarted
  assert.equal(bytes.length, 44 + SAMPLE_RATE * SECONDS * 2 * 2)

  const totalMs = scheduleMs + encodeMs
  // Generous for slow CI runners: the real numbers are tens of ms for scheduling and a few hundred for the encode.
  console.log(`render budget: schedule x10 ${scheduleMs.toFixed(1)} ms, encode 60 s stereo ${encodeMs.toFixed(1)} ms, total ${totalMs.toFixed(1)} ms`)
  assert.ok(totalMs < 20000, `scheduling + encoding 60 s took ${totalMs.toFixed(0)} ms, over the 20 s budget`)
})
