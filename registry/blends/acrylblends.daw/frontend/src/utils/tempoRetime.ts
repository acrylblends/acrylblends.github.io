/**
 * Keeping an arrangement on its bars when the tempo map changes: every clip start, MIDI note time and length, section
 * edge and the loop move to the second their beat now falls on (the old map's beats, the new map's seconds). Audio
 * clips move their start but keep their length (audio does not follow a tempo without stretching), and a warped clip
 * still stretches by the project BPM. Import-free, so a test and the editor use the same conversion.
 */
import { beatsToSeconds, secondsToBeats, type TempoChange } from './tempoMap.ts'

interface RetimeNote {
  startSec: number
  durationSec: number
}

interface RetimeClip {
  type?: string
  timelineStart: number
  trimStart: number
  trimEnd: number
  notes?: RetimeNote[]
}

interface RetimeSection {
  startSec: number
  endSec: number
}

export interface RetimeProject {
  bpm: number
  tempoMap?: TempoChange[]
  lanes: { clips: RetimeClip[] }[]
  sections?: RetimeSection[]
  loopRegion?: { start: number; end: number; enabled: boolean }
}

export interface RetimeResult<T extends RetimeProject> {
  project: T & { tempoMap: TempoChange[] }
  moved: { midiClips: number; audioClips: number; notes: number; sections: number }
}

const minute = (bpm: number): number => (Number.isFinite(bpm) && bpm > 0 ? bpm : 120)

export function retimeForTempoMap<T extends RetimeProject>(project: T, newMap: readonly TempoChange[]): RetimeResult<T> {
  const bpm = minute(project.bpm)
  const oldMap = project.tempoMap ?? []
  const at = (seconds: number): number => beatsToSeconds(bpm, newMap, secondsToBeats(bpm, oldMap, seconds))
  const moved = { midiClips: 0, audioClips: 0, notes: 0, sections: 0 }

  const lanes = project.lanes.map((lane) => ({
    ...lane,
    clips: lane.clips.map((clip) => {
      const start = at(clip.timelineStart)
      if (clip.type === 'midi') {
        moved.midiClips += 1
        const length = clip.trimEnd - clip.trimStart
        const end = at(clip.timelineStart + length)
        const trimStart = clip.trimStart
        const notes = (clip.notes ?? []).map((note) => {
          moved.notes += 1
          const globalStart = clip.timelineStart + (note.startSec - clip.trimStart)
          const globalEnd = globalStart + note.durationSec
          return {
            ...note,
            startSec: Math.max(0, trimStart + (at(globalStart) - start)),
            durationSec: Math.max(0.01, at(globalEnd) - at(globalStart)),
          }
        })
        return { ...clip, timelineStart: start, trimStart, trimEnd: trimStart + Math.max(0.01, end - start), notes }
      }
      moved.audioClips += 1
      return { ...clip, timelineStart: start }
    }),
  }))

  const sections = project.sections?.map((section) => {
    moved.sections += 1
    const startSec = at(section.startSec)
    const endSec = Math.max(startSec + 0.1, at(section.endSec))
    return { ...section, startSec, endSec }
  })

  const loopRegion = project.loopRegion
    ? { ...project.loopRegion, start: at(project.loopRegion.start), end: at(project.loopRegion.end), enabled: project.loopRegion.enabled }
    : undefined

  return {
    project: {
      ...project,
      lanes,
      ...(sections !== undefined ? { sections } : {}),
      ...(loopRegion !== undefined ? { loopRegion } : {}),
      tempoMap: [...newMap],
    } as T & { tempoMap: TempoChange[] },
    moved,
  }
}
