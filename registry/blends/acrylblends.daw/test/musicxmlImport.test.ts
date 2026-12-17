/** MusicXML in, ticks out: the parser (import-free) reads what the exporter writes and what a notation app sends. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { QUARTER_TICKS, keyNameOf, parseMusicXml, parseXml } from '../frontend/src/utils/musicxmlImport.ts'
import { projectToMusicXml } from '../frontend/src/utils/projectMusicXml.ts'

test('our own MusicXML export comes back: pitches, ticks, tempo, key, meter, bars, title', () => {
  const xml = projectToMusicXml({
    bpm: 120,
    lanes: [{
      name: 'Lead',
      clips: [{
        type: 'midi', timelineStart: 0, trimStart: 0,
        notes: [
          { note: 60, startSec: 0, durationSec: 0.5 },
          { note: 64, startSec: 0.5, durationSec: 0.5 },
          { note: 67, startSec: 2, durationSec: 1 },
        ],
      }],
    }],
  }, 'Round trip')
  const parsed = parseMusicXml(xml)
  assert.equal(parsed.title, 'Round trip')
  assert.equal(parsed.part, 'Lead')
  assert.equal(parsed.partCount, 1)
  assert.equal(parsed.tempo, 120)
  assert.equal(parsed.key, 'C')
  assert.deepEqual(parsed.meter, [4, 4])
  assert.equal(parsed.bars, 2)
  assert.deepEqual(parsed.notes.map((n) => [n.pitch, n.startTicks, n.durTicks]), [[60, 0, 24], [64, 24, 24], [67, 96, 48]])
  assert.deepEqual(parsed.chords, [])
  assert.equal(parsed.warnings.length, 0)
  // a quarter is QUARTER_TICKS: one beat of the export above
  assert.equal(QUARTER_TICKS, 24)
})

test('a hand-written score: two voices, backup, a tie, a rest, a chord symbol, a meter change', () => {
  const xml = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <work><work-title>Two voices</work-title></work>
  <part-list><score-part id="P1"><part-name>Lead</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>2</divisions><key><fifths>3</fifths><mode>minor</mode></key><time><beats>3</beats><beat-type>4</beat-type></time></attributes>
      <direction><sound tempo="96"/></direction>
      <harmony><root><root-step>F</root-step><root-alter>1</root-alter></root><kind>minor</kind></harmony>
      <note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><voice>1</voice><tie type="start"/></note>
      <note><pitch><step>G</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice></note>
      <backup><duration>6</duration></backup>
      <note><pitch><step>C</step><octave>3</octave></pitch><duration>6</duration><voice>2</voice></note>
    </measure>
    <measure number="2">
      <attributes><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><voice>1</voice><tie type="stop"/></note>
      <note><rest/><duration>2</duration><voice>1</voice></note>
      <note><pitch><step>A</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice></note>
    </measure>
  </part>
</score-partwise>`
  const parsed = parseMusicXml(xml)
  assert.equal(parsed.tempo, 96)
  assert.equal(parsed.key, 'F#m')
  assert.deepEqual(parsed.meter, [3, 4])
  assert.deepEqual(parsed.meters, [{ bar: 1, meter: [4, 4] }])
  assert.equal(parsed.bars, 2)
  assert.deepEqual(parsed.chords, [{ bar: 0, beat: 0, name: 'F#m' }])
  // divisions 2: one division is 12 ticks. The F#4 tie is one note of 48 + 48 ticks; the G4 is 24; the A4 follows a
  // rest in a 4/4 bar that starts at tick 72; C3 sounds under the first bar in voice 2.
  assert.deepEqual(
    parsed.notes.map((n) => [n.voice, n.pitch, n.startTicks, n.durTicks]),
    [['2', 48, 0, 72], ['1', 66, 0, 96], ['1', 67, 48, 24], ['1', 69, 144, 24]],
  )
})

test('a pickup measure is moved to the end of bar 1, so the next bar starts on the bar line', () => {
  const xml = `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Lead</part-name></score-part></part-list>
<part id="P1">
  <measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration></note></measure>
  <measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration></note>
    <note><rest/><duration>0</duration></note></measure>
</part></score-partwise>`
  const parsed = parseMusicXml(xml)
  assert.deepEqual(parsed.notes.map((n) => [n.pitch, n.startTicks, n.durTicks]), [[60, 72, 24], [62, 96, 96]])
  assert.ok(parsed.warnings.some((w) => /pickup/i.test(w)))
})

test('the melody part wins when a file has several; part names and titles are read', () => {
  const part = (id: string, name: string, pitch: string) => `<score-part id="${id}"><part-name>${name}</part-name></score-part>`
  const p = (id: string, step: string) => `<part id="${id}"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>${step}</step><octave>4</octave></pitch><duration>4</duration></note></measure></part>`
  const xml = `<score-partwise version="4.0"><work><work-title>Tune</work-title></work><part-list>${part('P1', 'Piano', 'C')}${part('P2', 'Melody', 'E')}</part-list>${p('P1', 'C')}${p('P2', 'E')}</score-partwise>`
  const parsed = parseMusicXml(xml)
  assert.equal(parsed.part, 'Melody')
  assert.equal(parsed.partCount, 2)
  assert.deepEqual(parsed.notes.map((n) => n.pitch), [64])
  assert.ok(parsed.warnings.some((w) => /2 parts/i.test(w)))
})

test('keys are named in the editor’s sharp-spelling ABC form for every mode', () => {
  assert.equal(keyNameOf(0, 'major'), 'C')
  assert.equal(keyNameOf(0, 'minor'), 'Am')
  assert.equal(keyNameOf(3, 'minor'), 'F#m')
  assert.equal(keyNameOf(-3, 'major'), 'D#')
  assert.equal(keyNameOf(2, 'mixolydian'), 'Gmix')
  assert.equal(keyNameOf(1, 'dorian'), 'Ador')
})

test('what is not a score-partwise with notes says so', () => {
  assert.throws(() => parseMusicXml('<score-timewise version="4.0"></score-timewise>'), /score-timewise/)
  assert.throws(() => parseMusicXml('<html><body>no</body></html>'), /not a MusicXML/)
  assert.throws(() => parseMusicXml('<score-partwise version="4.0"><part-list></part-list><part id="P1"><measure number="1"><note><rest/><duration>4</duration></note></measure></part></score-partwise>'), /no pitched notes/)
  // the little XML reader: elements, attributes, entities, comments
  const root = parseXml('<?xml version="1.0"?><!-- hi --><a b="1&amp;2"><c>&lt;x&gt;</c></a>')
  assert.equal(root?.name, 'a')
  assert.equal(root?.attrs.b, '1&2')
  assert.equal(root?.children[0]?.text, '<x>')
})
