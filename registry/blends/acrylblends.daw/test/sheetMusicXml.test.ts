/** The MusicXML viewer's data: rehearsal sections, notes in seconds at the file's tempo or a practice scale. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseMusicXml } from '../frontend/src/utils/musicxmlImport.ts'
import { sectionLabels, sheetNotes, sheetTotalSec } from '../frontend/src/utils/sheetMusicXml.ts'

const XML = `<?xml version="1.0"?>
<score-partwise version="4.0">
  <work><work-title>Sheet test</work-title></work>
  <part-list><score-part id="P1"><part-name>Vocal</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>120</per-minute></metronome></direction-type><sound tempo="120"/></direction>
      <direction><direction-type><rehearsal>Intro</rehearsal></direction-type></direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type></note>
      <note><rest/><duration>6</duration><voice>1</voice><type>half</type></note>
    </measure>
    <measure number="2">
      <direction><direction-type><rehearsal>Pre-chorus</rehearsal></direction-type></direction>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>8</duration><voice>1</voice><type>whole</type></note>
    </measure>
  </part>
</score-partwise>`

test('a MusicXML score reads its rehearsal marks as sections and its notes as piano seconds', () => {
  const parsed = parseMusicXml(XML)
  assert.deepEqual(parsed.sections, [{ bar: 0, name: 'Intro' }, { bar: 1, name: 'Pre-chorus' }])
  assert.deepEqual(sectionLabels(parsed), [{ bar: 1, name: 'Intro' }, { bar: 2, name: 'Pre-chorus' }])
  const notes = sheetNotes(parsed)
  // 120 BPM: a quarter is 0.5 s; the C4 is a quarter at 0, the E4 a whole note at beat 3 (tick 96 → 2 s)
  assert.deepEqual(notes.map((n) => [n.note, n.startSec]), [[60, 0], [64, 2]])
  assert.equal(notes[0]!.durationSec, 0.48)
  assert.equal(notes[1]!.durationSec, 1.92)
  assert.equal(sheetTotalSec(parsed), 4)
  // at half speed everything takes twice as long
  assert.equal(sheetNotes(parsed, 0.5)[1]!.startSec, 4)
  assert.equal(sheetTotalSec(parsed, 0.5), 8)
  assert.ok(notes.every((n) => n.channel === 1 && n.velocity > 0))
})
