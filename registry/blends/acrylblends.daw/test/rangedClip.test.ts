/** A ranged buffer (a long WAV decoded by its used range) resolves for its clips and trims into it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { scheduleClips } from '../frontend/src/audio/scheduleClips.ts'

const buffer = { duration: 10, sampleRate: 48000, numberOfChannels: 2 } as unknown as AudioBuffer

test('the scheduler trims a ranged clip into the ranged buffer', () => {
  const buffers = new Map<string, AudioBuffer>([['/api/tracks/9/audio#100', buffer]])
  const clips = scheduleClips({
    bpm: 120,
    lanes: [{ clips: [{ type: 'audio', sourceUrl: '/api/tracks/9/audio', timelineStart: 0, trimStart: 103, trimEnd: 108 }] }],
    }, buffers)
  assert.equal(clips.length, 1)
  assert.equal(clips[0]!.trimStart, 3)
  assert.equal(clips[0]!.trimEnd, 8)
  assert.equal(clips[0]!.buffer, buffer)
})

test('a plain full buffer still wins over a ranged one', () => {
  const full = { duration: 180 } as unknown as AudioBuffer
  const buffers = new Map<string, AudioBuffer>([['/api/tracks/9/audio', full], ['/api/tracks/9/audio#100', buffer]])
  const clips = scheduleClips({
    bpm: 120,
    lanes: [{ clips: [{ type: 'audio', sourceUrl: '/api/tracks/9/audio', timelineStart: 0, trimStart: 103, trimEnd: 108 }] }],
  }, buffers)
  assert.equal(clips[0]!.buffer, full)
  assert.equal(clips[0]!.trimStart, 103)
})

test('a windowed source schedules one piece per decoded window, fades only at the clip’s own edges', () => {
  const win0 = { duration: 30 } as unknown as AudioBuffer
  const win1 = { duration: 30 } as unknown as AudioBuffer
  const buffers = new Map<string, AudioBuffer>([['/api/tracks/9/audio#0', win0], ['/api/tracks/9/audio#30', win1]])
  const clips = scheduleClips({
    bpm: 120,
    lanes: [{ clips: [{ type: 'audio', sourceUrl: '/api/tracks/9/audio', timelineStart: 0, trimStart: 0, trimEnd: 60, fadeInDuration: 0.1, fadeOutDuration: 0.2 }] }],
  }, buffers)
  assert.equal(clips.length, 2)
  assert.deepEqual(
    clips.map((c) => [c.timelineStart, c.trimStart, c.trimEnd, c.fadeInDuration, c.fadeOutDuration]),
    [[0, 0, 30, 0.1, undefined], [30, 0, 30, undefined, 0.2]],
  )
  assert.equal(clips[0]!.buffer, win0)
  assert.equal(clips[1]!.buffer, win1)
})

test('with windows missing, only the decoded part is scheduled; a clip inside a later window maps into it', () => {
  const win0 = { duration: 30 } as unknown as AudioBuffer
  const partial = scheduleClips({
    bpm: 120,
    lanes: [{ clips: [{ type: 'audio', sourceUrl: '/api/tracks/9/audio', timelineStart: 0, trimStart: 5, trimEnd: 40 }] }],
  }, new Map<string, AudioBuffer>([['/api/tracks/9/audio#0', win0]]))
  assert.deepEqual(partial.map((c) => [c.timelineStart, c.trimStart, c.trimEnd]), [[0, 5, 30]])
  const win1 = { duration: 30 } as unknown as AudioBuffer
  const mid = scheduleClips({
    bpm: 120,
    lanes: [{ clips: [{ type: 'audio', sourceUrl: '/api/tracks/9/audio', timelineStart: 10, trimStart: 100, trimEnd: 120 }] }],
  }, new Map<string, AudioBuffer>([['/api/tracks/9/audio#0', win0], ['/api/tracks/9/audio#90', win1]]))
  assert.equal(mid.length, 1)
  assert.deepEqual([mid[0]!.timelineStart, mid[0]!.trimStart, mid[0]!.trimEnd], [10, 10, 30])
})
