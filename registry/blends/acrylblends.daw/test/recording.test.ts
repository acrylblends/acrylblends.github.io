/** The take recorder's helpers: chunks joined, a duration, a take file name. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { concatRecordedChunks, recordedSeconds, takeFileName } from '../frontend/src/utils/recording.ts'

test('chunks join in order into one buffer', () => {
  const joined = concatRecordedChunks([new Float32Array([1, 2]), new Float32Array([3]), new Float32Array([]), new Float32Array([4, 5, 6])])
  assert.deepEqual([...joined], [1, 2, 3, 4, 5, 6])
  assert.equal(concatRecordedChunks([]).length, 0)
})

test('the duration is samples over the rate', () => {
  assert.equal(recordedSeconds(new Float32Array(48000 * 2), 48000), 2)
  assert.equal(recordedSeconds(new Float32Array(10), 0), 0)
})

test('a take gets a name with the time', () => {
  assert.equal(takeFileName(new Date(2026, 11, 18, 9, 5, 7)), 'Take 09-05-07.wav')
})
