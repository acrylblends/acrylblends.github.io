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
