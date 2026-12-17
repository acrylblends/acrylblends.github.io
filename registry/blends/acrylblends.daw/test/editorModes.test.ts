/** The Write-mode budget: seven controls at rest, and the mode is remembered by its stored value. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WRITE_CONTROL_BUDGET, WRITE_PRIMARY_CONTROLS, storedEditorMode } from '../frontend/src/utils/editorModes.ts'

test('Write mode shows at most seven controls at rest', () => {
  assert.ok(WRITE_PRIMARY_CONTROLS.length <= WRITE_CONTROL_BUDGET)
  assert.equal(new Set(WRITE_PRIMARY_CONTROLS).size, WRITE_PRIMARY_CONTROLS.length)
})

test('an unknown or missing stored mode is write', () => {
  assert.equal(storedEditorMode(null), 'write')
  assert.equal(storedEditorMode('write'), 'write')
  assert.equal(storedEditorMode('mix'), 'mix')
  assert.equal(storedEditorMode('something'), 'write')
})
