import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseChart, playOrder } from '../plugins/harmony/chart.ts'

test('a chart is sections of bars of chords', () => {
  const chart = parseChart('[A] | Cmaj7 Dm7 | Gm7 C7 | Am7 D7 | Gm7 C7 |')
  assert.equal(chart.sections.length, 1)
  assert.equal(chart.sections[0]?.label, 'A')
  assert.equal(chart.sections[0]?.bars.length, 4)
  assert.equal(chart.bars, 4)
  assert.deepEqual(chart.sections[0]?.bars[0]?.chords.map((c) => c.symbol), ['Cmaj7', 'Dm7'])
  assert.deepEqual(chart.sections[0]?.bars[0]?.chords[0]?.numbers, [1, 5, 8, 12])
})

test('sections come in order, and a bar without a marker starts A', () => {
  const chart = parseChart('Fmaj7 | Dm7\n[B] | Gm7 | C7')
  assert.deepEqual(chart.sections.map((s) => s.label), ['A', 'B'])
  assert.equal(chart.sections[0]?.bars.length, 2)
  assert.equal(chart.sections[1]?.bars.length, 2)
})

test('% repeats the bar before it', () => {
  const chart = parseChart('[A] | Cmaj7 | % | % |')
  const bars = chart.sections[0]?.bars ?? []
  assert.equal(bars.length, 3)
  assert.deepEqual(bars[1]?.chords.map((c) => c.symbol), ['Cmaj7'])
  assert.equal(bars[1]?.repeat, true)
  assert.equal(bars[2]?.repeat, true)
})

test('repeat marks are stripped from the bars', () => {
  const chart = parseChart('[A] |: Cmaj7 | Dm7 :|')
  assert.deepEqual(chart.sections[0]?.bars.map((b) => b.text), ['Cmaj7', 'Dm7', 'Cmaj7', 'Dm7'])
})

test('a typo costs one chord, not the chart', () => {
  const chart = parseChart('[A] | Cmaj7 ??? | Dm7 |')
  const bar = chart.sections[0]?.bars[0]
  assert.equal(bar?.text, 'Cmaj7 ???')
  assert.deepEqual(bar?.chords.map((c) => c.symbol), ['Cmaj7'])
  assert.equal(chart.bars, 2)
})

test('an empty chart is empty, not a failure', () => {
  assert.deepEqual(parseChart(''), { sections: [], bars: 0 })
  assert.deepEqual(parseChart('   \n  '), { sections: [], bars: 0 })
})

test('|: ... :| plays the span twice', () => {
  const chart = parseChart('[A] |: Cmaj7 | Dm7 :| Cmaj7 |')
  const bars = chart.sections[0]?.bars ?? []
  assert.equal(bars.length, 5)
  assert.deepEqual(bars.map((b) => b.chords[0]?.symbol), ['Cmaj7', 'Dm7', 'Cmaj7', 'Dm7', 'Cmaj7'])
  assert.equal(bars[2]?.repeat, true)
})

test('numbered endings are recognised and attached to their bars', () => {
  const chart = parseChart('[A] | Cmaj7 | [1] Dm7 | G7 | [2] Cmaj7 |')
  const bars = chart.sections[0]?.bars ?? []
  assert.equal(bars[0]?.ending, undefined, 'before the first ending mark, no ending')
  assert.equal(bars[1]?.ending, 1)
  assert.equal(bars[2]?.ending, 1, 'the ending runs until the next mark')
  assert.equal(bars[3]?.ending, 2)
})

test('navigation marks are bars with a directive and no chords', () => {
  const chart = parseChart('[A] | Cmaj7 | Dm7 | D.S. | [B] | Fmaj7 | Fine |')
  const a = chart.sections[0]?.bars ?? []
  assert.equal(a[2]?.directive, 'D.S.')
  assert.deepEqual(a[2]?.chords, [])
  const b = chart.sections[1]?.bars ?? []
  assert.equal(b[1]?.directive, 'Fine')
  assert.equal(chart.bars, 5)
})

test('a repeat with endings plays the first ending then the second', () => {
  const chart = parseChart('[A] |: Cmaj7 | [1] Dm7 | [2] G7 :|')
  const bars = chart.sections[0]?.bars.map((b) => b.chords[0]?.symbol) ?? []
  assert.deepEqual(bars, ['Cmaj7', 'Dm7', 'Cmaj7', 'G7'])
})

test('the form skips directive bars and honours D.S. and Fine', () => {
  const chart = parseChart('[A] | Cmaj7 | Dm7 | D.S. | [B] | Fmaj7 | Fine |')
  const order = playOrder(chart).map((b) => b.chords[0]?.symbol)
  assert.deepEqual(order, ['Cmaj7', 'Dm7', 'Cmaj7', 'Dm7', 'Fmaj7'])
})
