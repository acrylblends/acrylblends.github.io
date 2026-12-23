import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const docs = new URL('../docs/', import.meta.url)

/** Every feature the app ships must have a section and a screenshot in the docs, or the two drift apart. */
const FEATURES: [string, string][] = [
  ['prompter', 'prompter.png'],
  ['alternatives', 'alternatives.png'],
  ['harmonize', 'harmonize.png'],
  ['tracks', 'tracks.png'],
  ['euclid', 'euclid.png'],
  ['scale-chords', 'scales.png'],
  ['key-explorer', 'key-explorer.png'],
  ['scale-families', 'families.png'],
  ['chart-reader', 'endings.png'],
  ['rhythm-patterns', 'rhythms.png'],
  ['intervals', 'intervals.png'],
  ['voice-leading', 'voice-leading.png'],
  ['reharmonize', 'reharmonize.png'],
  ['chart-analysis', 'analysis.png'],
  ['song-roadmap', 'roadmap.png'],
  ['note-patterns', 'note-pattern.png'],
  ['tour', 'tour.png'],
  ['focus-mode', 'focus.png'],
  ['context-bar', 'context-bar.png'],
  ['groove-hooks', 'groove-hooks.png'],
  ['write-melody', 'write-melody.png'],
  ['mood-melody', 'mood-melody.png'],
  ['motif', 'motif.png'],
  ['probabilistic', 'probabilistic.png'],
  ['markov', 'markov.png'],
  ['persistence', 'persistence.png'],
  ['palette', 'palette.png'],
]

test('every released feature has a docs section and its screenshot', () => {
  const html = readFileSync(new URL('index.html', docs), 'utf8')
  for (const [id, image] of FEATURES) {
    assert.ok(html.includes(`id="${id}"`), `docs section #${id} is missing`)
    assert.ok(html.includes(`src="${image}"`), `docs image ${image} is not referenced`)
    assert.ok(existsSync(new URL(image, docs)), `docs image ${image} does not exist`)
  }
})

test('the docs portal lists its sections, and the images it references exist', () => {
  const html = readFileSync(new URL('index.html', docs), 'utf8')
  const sections = html.match(/<section id="[^"]+" data-title=/g) ?? []
  assert.ok(sections.length >= 10, `only ${sections.length} sections in the docs`)
  for (const match of html.matchAll(/<img src="([^"]+)"/g)) {
    assert.ok(existsSync(new URL(match[1], docs)), `referenced image ${match[1]} is missing`)
  }
})
