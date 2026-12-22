import { acceptHMRUpdate, defineStore } from 'pinia'
import * as projectsApi from '../api/projects'
import { defaultChannelSettings, defaultMasterSettings } from '../audio/mixerEngine'
import type { ChannelSettings, MasterSettings } from '../audio/mixerEngine'
import { clipEnd, clipDuration, projectDuration, stretchFactor } from '../audio/timelineTypes'
import { rippleAfterRemoval } from '../audio/ripple'
import { transposeNotes } from '../utils/transpose'
import { normalizeTempoMap, type TempoChange } from '../utils/tempoMap'
import { retimeForTempoMap, type RetimeProject } from '../utils/tempoRetime'
import type { Clip, TimelineLane, TimelineProject } from '../audio/timelineTypes'
import { i18n } from '../i18n'

const t = i18n.global.t

const DEFAULT_PX_PER_SECOND = 40
/** Baseline entry plus 30 undo steps. */
const HISTORY_LIMIT = 31

import { TRACK_COLORS } from '../utils/trackColors'

let laneColorIndex = 0

/** A clip that `holdRange` split, so throwing the AI variants away can put the original back. */
export interface HeldClip {
  laneId: string
  original: Clip
  /** Ids of the pieces the original was split into; the muted inner one is `innerId`. */
  pieceIds: string[]
  innerId: string
}

function newLane(name: string): TimelineLane {
  const colorId = TRACK_COLORS[laneColorIndex % TRACK_COLORS.length].id
  laneColorIndex++
  return { id: crypto.randomUUID(), name, clips: [], settings: defaultChannelSettings(), colorId }
}

function emptyProject(): TimelineProject {
  return {
    version: 1,
    lanes: [newLane(t('storeErrors.defaultLane', { n: 1 })), newLane(t('storeErrors.defaultLane', { n: 2 }))],
    master: defaultMasterSettings(),
    pxPerSecond: DEFAULT_PX_PER_SECOND,
    bpm: 120,
    snapEnabled: true,
  }
}

/**
 * Serialisation used for undo history. Zoom is view state rather than an edit,
 * so it is left out: undoing a clip move must not also jump the zoom back, and
 * zooming between two otherwise identical states must not count as a change.
 */
function serialize(project: TimelineProject): string {
  const { pxPerSecond: _zoom, ...rest } = project
  return JSON.stringify(rest)
}

export const useEditorStore = defineStore('editor', {
  state: () => ({
    projectId: null as number | null,
    projectName: t('storeErrors.newProject'),
    project: emptyProject() as TimelineProject,
    playheadSec: 0,
    playing: false,
    selectedClipId: null as string | null,
    selectedLaneId: null as string | null,
    dirty: false,
    /** What the server has (or, for a new project, the starting state); `dirty` is measured against it. */
    savedSnap: '',
    savedName: '',
    /**
     * Bumped whenever a different project is put in the store (newProject, a
     * loadProject that succeeded). A save that resolves after that belongs to
     * a project that is no longer open and must not write into the store.
     */
    session: 0,
    /** Bumped per loadProject/newProject call, so only the latest load may apply. */
    loadSeq: 0,
    loading: false,
    saving: false,
    error: null as string | null,
    /** The server's updated_at of the loaded project: a newer one means the agent (or another tab) edited it. */
    updatedAt: '',
    history: [] as string[],
    historyIndex: -1,
  }),
  getters: {
    totalDuration: (state) => projectDuration(state.project),
    canUndo: (state) => state.historyIndex > 0,
    canRedo: (state) => state.historyIndex >= 0 && state.historyIndex < state.history.length - 1,
  },
  actions: {
    /** Live (uncommitted) edit: unsaved until the gesture commits and is compared. */
    markDirty() {
      this.dirty = true
    },
    /** Unsaved = the last committed state or the name differs from what was saved. */
    refreshDirty(snap?: string) {
      const current = snap ?? this.history[this.historyIndex] ?? serialize(this.project)
      this.dirty = current !== this.savedSnap || this.projectName !== this.savedName
    },
    /** Marks `snap` / `name` as what the server has (or the clean starting point). */
    markSaved(snap: string, name: string) {
      this.savedSnap = snap
      this.savedName = name
      this.refreshDirty()
    },
    snapshot() {
      const snap = serialize(this.project)
      // Nothing changed since the last history entry (a click that selected a
      // clip without moving it, a slider dragged back to where it started):
      // do not spend an undo step.
      if (this.historyIndex >= 0 && this.history[this.historyIndex] === snap) {
        this.refreshDirty(snap)
        return
      }
      if (this.historyIndex >= 0 && this.historyIndex < this.history.length - 1) {
        this.history.splice(this.historyIndex + 1)
      }
      this.history.push(snap)
      if (this.history.length > HISTORY_LIMIT) {
        this.history.shift()
      }
      this.historyIndex = this.history.length - 1
      this.refreshDirty(snap)
    },
    restoreHistory(index: number) {
      if (!Number.isInteger(index) || index < 0 || index >= this.history.length) return
      const zoom = this.project.pxPerSecond
      this.project = { ...JSON.parse(this.history[index]), pxPerSecond: zoom }
      this.historyIndex = index
      this.refreshDirty()
    },
    undo() {
      if (!this.canUndo) return
      this.restoreHistory(this.historyIndex - 1)
    },
    redo() {
      if (!this.canRedo) return
      this.restoreHistory(this.historyIndex + 1)
    },
    commitSnapshot() {
      this.snapshot()
    },
    clearSelection() {
      this.selectedClipId = null
      this.selectedLaneId = null
    },
    setProjectName(name: string) {
      this.projectName = name
      this.refreshDirty()
    },
    newProject() {
      this.session++
      this.loadSeq++
      this.loading = false
      this.projectId = null
      this.updatedAt = ''
      this.projectName = t('storeErrors.newProject')
      this.project = emptyProject()
      this.playheadSec = 0
      this.playing = false
      this.selectedClipId = null
      this.selectedLaneId = null
      this.history = [serialize(this.project)]
      this.historyIndex = 0
      this.markSaved(this.history[0], this.projectName)
      this.error = null
    },
    async loadProject(id: number, options?: { keepPrevious?: boolean }) {
      const seq = ++this.loadSeq
      this.loading = true
      this.error = null
      // With keepPrevious the state before this load stays on the undo stack (an agent's edit was pulled in).
      const previous = options?.keepPrevious && this.projectId != null ? serialize(this.project) : null
      try {
        const full = await projectsApi.getProject(id)
        // A newer load or a new project took over while this one was fetching.
        if (seq !== this.loadSeq) return
        this.session++
        this.projectId = full.id
        this.projectName = full.name
        this.updatedAt = full.updated_at
        this.project = full.data
        this.playheadSec = 0
        this.playing = false
        this.selectedClipId = null
        this.selectedLaneId = null
        this.history = [serialize(this.project)]
        this.historyIndex = 0
        if (previous !== null && previous !== this.history[0]) {
          this.history = [previous, this.history[0]!]
          this.historyIndex = 1
        }
        this.markSaved(this.history[this.historyIndex]!, this.projectName)
      } catch (e) {
        if (seq === this.loadSeq) this.error = e instanceof Error ? e.message : String(e)
      } finally {
        if (seq === this.loadSeq) this.loading = false
      }
    },
    /**
     * Resolves to true when the project was written and is still the one in
     * the store. Failures land in `error`.
     */
    async save(): Promise<boolean> {
      const session = this.session
      const sentSnap = serialize(this.project)
      const sentName = this.projectName
      this.saving = true
      this.error = null
      try {
        if (this.projectId == null) {
          const created = await projectsApi.createProject(sentName, this.project)
          // Another project was opened while the request was in flight. The
          // new record exists on the server, but its id and saved state must
          // not be attached to the project that is open now.
          if (session !== this.session) return false
          this.projectId = created.id
          this.updatedAt = created.updated_at
        } else {
          const saved = await projectsApi.updateProject(this.projectId, { name: sentName, data: this.project })
          if (session !== this.session) return false
          this.updatedAt = saved.updated_at
        }
        // Edits made while the request was in flight still count as unsaved.
        // Compare the live project, not the last undo step: a lane rename
        // being typed or a slider mid-drag is not in the history yet.
        this.savedSnap = sentSnap
        this.savedName = sentName
        this.refreshDirty(serialize(this.project))
        return true
      } catch (e) {
        if (session === this.session) this.error = e instanceof Error ? e.message : String(e)
        return false
      } finally {
        this.saving = false
      }
    },
    addLane() {
      const lane = newLane(t('storeErrors.defaultLane', { n: this.project.lanes.length + 1 }))
      this.project.lanes.push(lane)
      this.snapshot()
      return lane
    },
    /** Adds several lanes in one undo step (the variants of an AI part). Returns their ids. */
    insertLanes(specs: { name: string; colorId?: string; muted?: boolean; volume?: number; clips: Clip[] }[]): string[] {
      const ids: string[] = []
      for (const spec of specs) {
        const lane = newLane(spec.name)
        if (spec.colorId) lane.colorId = spec.colorId
        lane.settings.muted = !!spec.muted
        if (spec.volume != null) lane.settings.volume = spec.volume
        lane.clips.push(...spec.clips)
        this.project.lanes.push(lane)
        ids.push(lane.id)
      }
      this.snapshot()
      return ids
    },
    /**
     * Replaces a lane that plays one whole track (`sourceUrl`) with one lane per stem of that track: every clip is
     * copied onto each stem lane with the same position, trims, fades and warp, and each stem lane takes the
     * lane's volume, pan and effects. One undo step. Returns the new lane ids ([] if the lane is gone or holds
     * other sources too).
     */
    splitLaneIntoStems(laneId: string, sourceUrl: string, stems: { label: string; url: string; colorId: string }[]): string[] {
      const idx = this.project.lanes.findIndex((l) => l.id === laneId)
      const lane = this.project.lanes[idx]
      if (!lane || !stems.length || lane.clips.some((c) => c.sourceUrl !== sourceUrl)) return []
      const settings = JSON.stringify(lane.settings)
      const stemLanes = stems.map((s) => {
        const stemLane = newLane(`${lane.name}: ${s.label}`)
        stemLane.colorId = s.colorId
        stemLane.settings = JSON.parse(settings)
        stemLane.clips = lane.clips.map((c) => ({ ...c, id: crypto.randomUUID(), sourceUrl: s.url, sourceLabel: `${c.sourceLabel}: ${s.label}` }))
        return stemLane
      })
      this.project.lanes.splice(idx, 1, ...stemLanes)
      if (this.selectedLaneId === laneId) this.selectedLaneId = stemLanes[0].id
      this.selectedClipId = null
      this.snapshot()
      return stemLanes.map((l) => l.id)
    },
    /**
     * Keeps one variant lane (unmuted, optionally renamed) and drops the others, in one undo step.
     * `held` are the originals a variant plays over (see holdRange): with a kept variant their muted
     * inner pieces are deleted (the variant replaces them); without one the originals are put back.
     */
    resolveVariantLanes(keepId: string | null, dropIds: string[], name?: string, held: HeldClip[] = []) {
      this.project.lanes = this.project.lanes.filter((l) => !dropIds.includes(l.id))
      const kept = keepId ? this.project.lanes.find((l) => l.id === keepId) : undefined
      if (kept) {
        kept.settings = { ...kept.settings, muted: false }
        if (name) kept.name = name
      }
      for (const h of held) {
        const lane = this.project.lanes.find((l) => l.id === h.laneId)
        if (!lane) continue
        if (kept) {
          lane.clips = lane.clips.filter((c) => c.id !== h.innerId)
        } else if (h.pieceIds.every((id) => lane.clips.some((c) => c.id === id))) {
          // Untouched since the split: restore the original clip exactly.
          const at = lane.clips.findIndex((c) => c.id === h.pieceIds[0])
          lane.clips = lane.clips.filter((c) => !h.pieceIds.includes(c.id))
          lane.clips.splice(Math.min(at, lane.clips.length), 0, h.original)
        } else {
          const inner = lane.clips.find((c) => c.id === h.innerId)
          if (inner) inner.muted = false
        }
      }
      if (this.selectedLaneId && dropIds.includes(this.selectedLaneId)) this.selectedLaneId = null
      if (this.selectedClipId && held.some((h) => h.innerId === this.selectedClipId)) this.selectedClipId = null
      this.snapshot()
    },
    /**
     * Silences [start, end) on the given lanes so an AI variant can play there instead: every
     * audio clip crossing the range is split at its edges and the inner piece is muted (the outer
     * pieces get `fadeOut` / `fadeIn` at the cut).
     * No undo step of its own: the caller commits it together with the variant lanes.
     */
    holdRange(laneIds: string[], start: number, end: number, fadeOut: number, fadeIn: number): HeldClip[] {
      const held: HeldClip[] = []
      const bpm = this.project.bpm
      for (const lane of this.project.lanes) {
        if (!laneIds.includes(lane.id)) continue
        const next: Clip[] = []
        for (const clip of lane.clips) {
          const ts = clip.timelineStart
          const te = clipEnd(clip, bpm)
          if (clip.type === 'midi' || clip.muted || te <= start || ts >= end) {
            next.push(clip)
            continue
          }
          const sf = stretchFactor(clip, bpm)
          const at = (time: number) => clip.trimStart + (time - ts) / sf // timeline -> source seconds
          const pieces: Clip[] = []
          if (ts < start) pieces.push({ ...clip, id: crypto.randomUUID(), trimEnd: at(start), fadeOutDuration: fadeOut })
          const inner: Clip = {
            ...clip,
            id: crypto.randomUUID(),
            timelineStart: Math.max(ts, start),
            trimStart: at(Math.max(ts, start)),
            trimEnd: at(Math.min(te, end)),
            muted: true,
          }
          pieces.push(inner)
          if (te > end) {
            pieces.push({ ...clip, id: crypto.randomUUID(), timelineStart: end, trimStart: at(end), fadeInDuration: fadeIn })
          }
          next.push(...pieces)
          held.push({ laneId: lane.id, original: { ...clip }, pieceIds: pieces.map((p) => p.id), innerId: inner.id })
        }
        lane.clips = next
      }
      return held
    },
    /** Live edit; the lane commits one undo step when the name field loses focus. */
    renameLane(laneId: string, name: string) {
      const lane = this.project.lanes.find((l) => l.id === laneId)
      if (lane) {
        lane.name = name
        this.markDirty()
      }
    },
    removeLane(laneId: string) {
      this.project.lanes = this.project.lanes.filter((l) => l.id !== laneId)
      if (this.selectedLaneId === laneId) this.selectedLaneId = null
      this.snapshot()
    },
    /** A section names a span; clips stay where they are, so a section can never break playback. */
    addSection(name: string, startSec: number, endSec: number) {
      const sections = [...(this.project.sections ?? [])]
      sections.push({ id: crypto.randomUUID(), name, startSec: Math.max(0, startSec), endSec: Math.max(startSec + 0.1, endSec) })
      sections.sort((a, b) => a.startSec - b.startSec)
      this.project.sections = sections
      this.snapshot()
    },
    /** Transposes every MIDI note of one clip (clipId given) or of the whole project by whole semitones; one undo step. */
    transposeMidi(semitones: number, clipId?: string | null) {
      const shift = Math.round(semitones)
      if (shift === 0) return
      let changed = 0
      for (const lane of this.project.lanes) {
        for (const clip of lane.clips) {
          if (clip.type !== 'midi' || !clip.notes) continue
          if (clipId && clip.id !== clipId) continue
          clip.notes = transposeNotes(clip.notes, shift)
          changed += clip.notes.length
        }
      }
      if (changed > 0) this.snapshot()
    },
    /**
     * A pasted lead-sheet chart: its sections (appended to the timeline's) and one chord pad lane, in a single undo
     * step; the loop covers the chart and the playhead goes back to its start.
     */
    applyChart(
      sections: { name: string; startSec: number; endSec: number }[],
      notes: NonNullable<Clip['notes']>,
      endSec: number,
      backing?: { bass?: NonNullable<Clip['notes']>; drums?: NonNullable<Clip['notes']> },
    ) {
      const added = sections.map((section) => ({
        id: crypto.randomUUID(),
        name: section.name,
        startSec: Math.max(0, section.startSec),
        endSec: Math.max(section.startSec + 0.1, section.endSec),
      }))
      this.project.sections = [...(this.project.sections ?? []), ...added].sort((a, b) => a.startSec - b.startSec)
      if (notes.length > 0) {
        const lane = newLane('Chart chords')
        lane.colorId = 'purple'
        lane.clips.push({
          id: crypto.randomUUID(),
          type: 'midi',
          sourceLabel: 'Chart chords',
          timelineStart: 0,
          trimStart: 0,
          trimEnd: Math.max(0.1, endSec),
          fadeInDuration: 0,
          fadeOutDuration: 0,
          instrument: 'triangle',
          notes,
        })
        this.project.lanes.push(lane)
      }
      const extra: [string, string, NonNullable<Clip['notes']> | undefined][] = [
        ['Chart bass', 'blue', backing?.bass],
        ['Chart drums', 'yellow', backing?.drums],
      ]
      for (const [name, colorId, laneNotes] of extra) {
        if (!laneNotes || laneNotes.length === 0) continue
        const lane = newLane(name)
        lane.colorId = colorId
        lane.clips.push({
          id: crypto.randomUUID(),
          type: 'midi',
          sourceLabel: name,
          timelineStart: 0,
          trimStart: 0,
          trimEnd: Math.max(0.1, endSec),
          fadeInDuration: 0,
          fadeOutDuration: 0,
          instrument: 'triangle',
          notes: laneNotes,
        })
        this.project.lanes.push(lane)
      }
      if (endSec > 0) this.project.loopRegion = { start: 0, end: endSec, enabled: true }
      this.snapshot()
    },
    renameSection(id: string, name: string) {
      const section = this.project.sections?.find((s) => s.id === id)
      if (!section) return
      section.name = name
      this.snapshot()
    },
    /** Copies a section and the clips that start inside it to just after it, with fresh ids. */
    duplicateSection(id: string) {
      const section = this.project.sections?.find((s) => s.id === id)
      if (!section) return
      const length = section.endSec - section.startSec
      const at = section.endSec
      const copy: typeof section = { id: crypto.randomUUID(), name: `${section.name} copy`, startSec: at, endSec: at + length, overrides: section.overrides ? JSON.parse(JSON.stringify(section.overrides)) : undefined }
      for (const lane of this.project.lanes) {
        const inside = lane.clips.filter((c) => c.timelineStart >= section.startSec && c.timelineStart < section.endSec)
        for (const clip of inside) lane.clips.push({ ...(JSON.parse(JSON.stringify(clip)) as Clip), id: crypto.randomUUID(), timelineStart: clip.timelineStart + length })
      }
      this.project.sections = [...(this.project.sections ?? []), copy].sort((a, b) => a.startSec - b.startSec)
      this.snapshot()
    },

    removeSection(id: string) {
      if (!this.project.sections) return
      this.project.sections = this.project.sections.filter((s) => s.id !== id)
      this.snapshot()
    },

    updateLaneColor(laneId: string, colorId: string) {
      const lane = this.project.lanes.find((l) => l.id === laneId)
      if (lane) {
        lane.colorId = colorId
        this.snapshot()
      }
    },
    addClip(laneId: string, clip: Clip) {
      const lane = this.project.lanes.find((l) => l.id === laneId)
      if (lane) {
        lane.clips.push(clip)
        this.snapshot()
      }
    },
    /** Turns ripple edit on or off (it is remembered in the project). */
    toggleRipple() {
      this.project.rippleEdit = !this.project.rippleEdit
      this.snapshot()
    },
    removeClip(clipId: string) {
      for (const lane of this.project.lanes) {
        const idx = lane.clips.findIndex((c) => c.id === clipId)
        if (idx !== -1) {
          const removed = lane.clips[idx]!
          if (this.project.rippleEdit) {
            const duration = clipDuration(removed, this.project.bpm)
            lane.clips = rippleAfterRemoval(lane.clips.filter((c) => c.id !== clipId), removed.timelineStart, duration)
          } else {
            lane.clips.splice(idx, 1)
          }
          if (this.selectedClipId === clipId) this.selectedClipId = null
          this.snapshot()
          return
        }
      }
    },
    /**
     * Cuts a clip in two at a timeline time; returns the right half's id, or null when the time
     * is not inside the clip. The right half inherits everything (fades, mute/solo, MIDI data);
     * only the fades that sat at the cut are reset, so the two new edges get the automatic
     * micro-fade. No undo step of its own: the caller commits.
     */
    splitClip(clipId: string, time: number): string | null {
      for (const lane of this.project.lanes) {
        const clip = lane.clips.find((c) => c.id === clipId)
        if (!clip) continue
        const sf = stretchFactor(clip, this.project.bpm)
        // 0.001 margin to prevent splitting exactly at boundaries
        if (time <= clip.timelineStart + 0.001 || time >= clipEnd(clip, this.project.bpm) - 0.001) return null
        const cut = clip.trimStart + (time - clip.timelineStart) / sf
        const right: Clip = {
          ...clip,
          notes: clip.notes?.map((n) => ({ ...n })),
          id: crypto.randomUUID(),
          timelineStart: time,
          trimStart: cut,
          fadeInDuration: undefined,
        }
        clip.trimEnd = cut
        clip.fadeOutDuration = undefined
        lane.clips.push(right)
        if (this.selectedClipId === clipId) this.selectedClipId = right.id
        return right.id
      }
      return null
    },
    /** Removes [from, to) (timeline seconds) from a clip: what is left before and after stays in place. One undo step. */
    eraseClipRange(clipId: string, from: number, to: number) {
      const lane = this.project.lanes.find((l) => l.clips.some((c) => c.id === clipId))
      const clip = lane?.clips.find((c) => c.id === clipId)
      if (!lane || !clip || to <= from) return
      const start = clip.timelineStart
      const end = clipEnd(clip, this.project.bpm)
      const keepsLeft = from > start + 0.001
      const keepsRight = to < end - 0.001
      if (!keepsLeft && !keepsRight) {
        this.removeClip(clipId)
        return
      }
      // Cut at the far edge first: the piece after it is a new clip, and `clip` stays the left one.
      if (keepsRight) this.splitClip(clipId, to)
      if (keepsLeft) {
        const innerId = this.splitClip(clipId, from)
        if (innerId) lane.clips = lane.clips.filter((c) => c.id !== innerId)
      } else {
        lane.clips = lane.clips.filter((c) => c.id !== clipId)
      }
      if (this.selectedClipId && !lane.clips.some((c) => c.id === this.selectedClipId)) this.selectedClipId = null
      this.snapshot()
    },
    /**
     * Comping: on the selected clip's lane, keep `keepClipId` and cut every other clip out of [startSec, endSec).
     * The chosen take is already there; the other takes are split and the middle pieces removed (each cut undoable).
     * Returns how many other clips were touched.
     */
    compLane(laneId: string, keepClipId: string, startSec: number, endSec: number): number {
      const lane = this.project.lanes.find((l) => l.id === laneId)
      if (!lane || endSec <= startSec + 0.001) return 0
      if (!lane.clips.some((c) => c.id === keepClipId)) return 0
      let changed = 0
      for (const clip of lane.clips.filter((c) => c.id !== keepClipId)) {
        const from = Math.max(startSec, clip.timelineStart)
        const to = Math.min(endSec, clipEnd(clip, this.project.bpm))
        if (to <= from + 0.001) continue
        this.eraseClipRange(clip.id, from, to)
        changed += 1
      }
      if (changed > 0) this.selectedClipId = keepClipId
      return changed
    },
    updateClip(clipId: string, patch: Partial<Clip>, commit = false) {
      for (const lane of this.project.lanes) {
        const clip = lane.clips.find((c) => c.id === clipId)
        if (clip) {
          Object.assign(clip, patch)
          if (commit) {
            this.snapshot()
          } else {
            this.markDirty()
          }
          return
        }
      }
    },
    /**
     * `commit = false` applies a slider's intermediate value without an undo
     * step; the control emits a commit when the gesture ends.
     */
    updateLaneSettings(laneId: string, settings: ChannelSettings, commit = true) {
      const lane = this.project.lanes.find((l) => l.id === laneId)
      if (lane) {
        lane.settings = settings
        if (commit) this.snapshot()
        else this.markDirty()
      }
    },
    updateMasterSettings(settings: MasterSettings, commit = true) {
      this.project.master = settings
      if (commit) this.snapshot()
      else this.markDirty()
    },
    setZoom(pxPerSecond: number) {
      this.project.pxPerSecond = Math.max(5, Math.min(400, pxPerSecond))
    },
    setBpm(bpm: number) {
      this.project.bpm = Math.max(20, Math.min(999, bpm))
      this.snapshot()
    },
    /**
     * A tempo map at bar boundaries (cleaned): bar 0 keeps the project's BPM; no changes at all clears the map. With
     * `retime` the arrangement stays on its bars: every clip start, MIDI note time and length, section edge and the
     * loop move to the second their beat now falls on (audio clips keep their length). One undo step.
     */
    setTempoMap(changes: readonly TempoChange[], retime = false) {
      const bpm = this.project.bpm || 120
      const normalized = normalizeTempoMap(bpm, changes)
      if (retime) {
        const result = retimeForTempoMap(this.project as unknown as RetimeProject, normalized)
        this.project.lanes = result.project.lanes as unknown as typeof this.project.lanes
        if (result.project.sections !== undefined) this.project.sections = result.project.sections as unknown as typeof this.project.sections
        if (result.project.loopRegion !== undefined) this.project.loopRegion = result.project.loopRegion
        if (normalized.length === 0) delete this.project.tempoMap
        else this.project.tempoMap = normalized
      } else {
        if (normalized.length === 0) delete this.project.tempoMap
        else this.project.tempoMap = normalized
      }
      this.snapshot()
    },
    toggleSnap() {
      this.project.snapEnabled = !this.project.snapEnabled
      this.snapshot()
    },
    toggleLoop() {
      if (!this.project.loopRegion) {
        // Cover the whole project; 10 s when it is still empty.
        this.project.loopRegion = { start: 0, end: this.totalDuration > 0.1 ? this.totalDuration : 10, enabled: true }
      } else {
        this.project.loopRegion.enabled = !this.project.loopRegion.enabled
      }
      this.snapshot()
    },
    setLoopRegion(start: number, end: number) {
      if (this.project.loopRegion) {
        this.project.loopRegion.start = Math.max(0, start)
        this.project.loopRegion.end = Math.max(start + 0.1, end)
      } else {
        this.project.loopRegion = { start: Math.max(0, start), end: Math.max(start + 0.1, end), enabled: true }
      }
    },
  },
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useEditorStore, import.meta.hot))
}
