import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COMMANDS, commandForKey, filterCommands } from '../plugins/composer/commands.js'

test('the palette lists every screen and the transport, with unique ids', () => {
  const ids = new Set(COMMANDS.map((c) => c.id))
  assert.equal(ids.size, COMMANDS.length, 'no duplicate command ids')
  for (const screen of ['compose', 'identify', 'hook', 'chart', 'pack']) assert.ok(ids.has(`screen:${screen}`))
  assert.ok(ids.has('transport:play') && ids.has('transport:stop'))
})

test('filtering matches every word of the query across label, group and hint', () => {
  assert.ok(filterCommands('hook').some((c) => c.id === 'screen:hook'))
  assert.ok(filterCommands('melody').some((c) => c.id === 'action:write-melody'))
  assert.deepEqual(filterCommands('zzz'), [])
  assert.equal(filterCommands('').length, COMMANDS.length)
  assert.ok(filterCommands('screen hook').some((c) => c.id === 'screen:hook'), 'two words, both must match')
})

test('shortcuts map to commands: 1-5 to the screens, space to play', () => {
  assert.equal(commandForKey('1')?.id, 'screen:compose')
  assert.equal(commandForKey('5')?.id, 'screen:pack')
  assert.equal(commandForKey('space')?.id, 'transport:play')
  assert.equal(commandForKey('f12'), null)
})
