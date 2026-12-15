import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { BUDGET, TOUR, budgetHolds } from '../plugins/composer/tour.js'

test('the tour covers the budget, and does not exceed it', () => {
  assert.equal(BUDGET, 7)
  assert.ok(TOUR.length <= BUDGET, 'a tour longer than the budget means the screen has too much')
  assert.ok(TOUR.every((step) => step.target !== '' && step.text.length > 20))
})

test('the Compose screen marks no more than seven primary controls', () => {
  const shell = readFileSync(new URL('../plugins/composer/index.ts', import.meta.url), 'utf8')
  const compose = shell.slice(shell.indexOf('data-screen="compose"'), shell.indexOf('data-screen="identify"'))
  const marked = compose.match(/data-primary/g) ?? []
  assert.ok(marked.length <= BUDGET, `the Compose screen marks ${marked.length} primary controls`)
  assert.ok(budgetHolds(marked))
})
