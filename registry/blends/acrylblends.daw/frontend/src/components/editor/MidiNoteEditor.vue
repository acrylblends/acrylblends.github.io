<script setup lang="ts">
// The piano roll of one MIDI clip: a row per semitone, a column per sixteenth. Click the grid adds a note, drag a
// note moves it, drag its right edge changes its length, double-click removes it. Every change is applied to the clip
// through the parent (which snapshots for undo).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { pianoKey } from '../../audio/pianoSynth'
import { SCRATCH_KEYS, scratchNote, scratchStart, scratchStep } from '../../utils/scratch'
import { addNote, moveNote, noteAtPoint, removeNote, resizeNote } from '../../audio/midiEdit'
import type { MidiNote } from '../../audio/miniMidiPlayer'

const props = defineProps<{ clip: { sourceLabel?: string; trimStart?: number; trimEnd?: number; notes?: MidiNote[]; instrument?: string }; bpm: number; playhead?: () => number }>()
const emit = defineEmits<{ close: []; apply: [notes: MidiNote[]]; instrument: [value: string]; transpose: [semitones: number] }>()
const INSTRUMENTS = ['triangle', 'sine', 'square', 'sawtooth', 'piano'] as const
const TRANSPOSE_STEPS = [-12, -1, 1, 12] as const

// ---- the melody scratchpad: A S D F G H J K (C major from middle C), recorded on the 1/8 grid at the playhead ----
const scratch = ref(false)
const held = new Map<string, { note: number; startSec: number }>()
const scratchTime = (): number => props.playhead?.() ?? 0
function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable === true)
}
function sorted(notes: MidiNote[]): MidiNote[] {
  return [...notes].sort((a, b) => a.startSec - b.startSec || a.note - b.note)
}
function toggleScratch(): void {
  if (scratch.value) releaseScratch()
  scratch.value = !scratch.value
}
function onScratchDown(event: KeyboardEvent): void {
  if (!scratch.value || event.repeat || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
  const key = event.key.toLowerCase()
  const note = SCRATCH_KEYS[key]
  if (note === undefined || held.has(key)) return
  // Capture phase, so the editor's own shortcuts (S = Save) never see a key the scratchpad took.
  event.preventDefault()
  event.stopPropagation()
  const step = scratchStep(props.bpm)
  held.set(key, { note, startSec: scratchStart(scratchTime(), step) })
  pianoKey(note, 100)
}
function onScratchUp(event: KeyboardEvent): void {
  const key = event.key.toLowerCase()
  const active = held.get(key)
  if (active === undefined) return
  event.preventDefault()
  event.stopPropagation()
  held.delete(key)
  const step = scratchStep(props.bpm)
  emit('apply', sorted([...notes.value, scratchNote(active.note, active.startSec, scratchTime(), step)]))
}
function releaseScratch(): void {
  if (held.size === 0) return
  const step = scratchStep(props.bpm)
  const now = scratchTime()
  const next = [...notes.value]
  for (const active of held.values()) next.push(scratchNote(active.note, active.startSec, now, step))
  held.clear()
  emit('apply', sorted(next))
}
onMounted(() => {
  window.addEventListener('keydown', onScratchDown, true)
  window.addEventListener('keyup', onScratchUp, true)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onScratchDown, true)
  window.removeEventListener('keyup', onScratchUp, true)
})
const { t } = useI18n()

const PX_PER_SEC = 96
const ROW_H = 10

const step = computed(() => (60 / (props.bpm || 120)) / 4)
const notes = computed<MidiNote[]>(() => props.clip.notes ?? [])
const totalSec = computed(() => Math.max(8, Number(props.clip.trimEnd ?? 4) || 4, ...notes.value.map((n) => n.startSec + n.durationSec)) + step.value * 4)
const minPitch = computed(() => Math.max(21, Math.min(60, ...notes.value.map((n) => n.note), ...(notes.value.length ? [] : [60])) - 2))
const maxPitch = computed(() => Math.min(108, Math.max(minPitch.value + 24, ...notes.value.map((n) => n.note))))
const rows = computed(() => maxPitch.value - minPitch.value + 1)
const widthPx = computed(() => Math.round(totalSec.value * PX_PER_SEC))
const heightPx = computed(() => rows.value * ROW_H)
const seconds = (clientX: number, el: HTMLElement): number => {
  const rect = el.getBoundingClientRect()
  return Math.max(0, (clientX - rect.left) / PX_PER_SEC)
}
const pitchAt = (clientY: number, el: HTMLElement): number => {
  const rect = el.getBoundingClientRect()
  return maxPitch.value - Math.floor((clientY - rect.top) / ROW_H)
}
const noteTop = (pitch: number): number => (maxPitch.value - pitch) * ROW_H
const noteLeft = (startSec: number): number => startSec * PX_PER_SEC
const noteWidth = (durationSec: number): number => Math.max(4, durationSec * PX_PER_SEC - 1)

// A note being dragged or resized: the working copy is what the pointer shows; the parent hears the result on release.
const draft = ref<MidiNote[] | null>(null)
const shown = computed<MidiNote[]>(() => draft.value ?? notes.value)
const drag = ref<{ index: number; mode: 'move' | 'resize'; startX: number; startY: number; baseStart: number; basePitch: number; baseDuration: number } | null>(null)
const gridEl = ref<HTMLElement | null>(null)

function commit(next: MidiNote[]): void {
  emit('apply', next)
}

function onGridClick(e: MouseEvent): void {
  if (drag.value || !gridEl.value) return
  const pitch = pitchAt(e.clientY, gridEl.value)
  if (pitch < minPitch.value || pitch > maxPitch.value) return
  if (noteAtPoint(notes.value, pitch, seconds(e.clientX, gridEl.value)) >= 0) return
  commit(addNote(notes.value, pitch, seconds(e.clientX, gridEl.value), step.value) as MidiNote[])
}

function onNoteDown(index: number, e: PointerEvent): void {
  e.stopPropagation()
  e.preventDefault()
  const note = notes.value[index]
  if (!note) return
  const target = e.target as HTMLElement
  drag.value = {
    index,
    mode: target.dataset.resize ? 'resize' : 'move',
    startX: e.clientX,
    startY: e.clientY,
    baseStart: note.startSec,
    basePitch: note.note,
    baseDuration: note.durationSec,
  }
  draft.value = notes.value.map((n) => ({ ...n }))
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp, { once: true })
}

function onPointerMove(e: PointerEvent): void {
  const d = drag.value
  if (!d || !draft.value) return
  const dx = (e.clientX - d.startX) / PX_PER_SEC
  if (d.mode === 'resize') {
    draft.value = resizeNote(draft.value, d.index, d.baseDuration + dx, step.value) as MidiNote[]
  } else {
    const dy = Math.round((e.clientY - d.startY) / ROW_H)
    draft.value = moveNote(draft.value, d.index, d.baseStart + dx, d.basePitch - dy, step.value) as MidiNote[]
  }
}

function onPointerUp(): void {
  window.removeEventListener('pointermove', onPointerMove)
  const final = draft.value
  drag.value = null
  draft.value = null
  if (final) commit(final)
}

function onNoteDoubleClick(index: number): void {
  commit(removeNote(notes.value, index) as MidiNote[])
}

</script>

<template>
  <div class="flex flex-col gap-2 rounded-lg border border-border bg-panel p-2" role="dialog" :aria-label="t('editor.pianoRoll')">
    <div class="flex items-center justify-between gap-2">
      <span class="truncate text-xs font-semibold uppercase tracking-wide text-text-dim">
        {{ t('editor.pianoRoll') }} · {{ clip.sourceLabel || t('editor.pianoRollUntitled') }}
      </span>
      <span class="flex items-center gap-2">
        <label class="flex items-center gap-1 text-[11px] text-text-dim" :title="t('editor.instrumentTitle')">
          {{ t('editor.instrument') }}
          <select
            class="rounded border border-border bg-panel-2 px-1 py-0.5 text-[11px] text-text"
            :value="clip.instrument || 'triangle'"
            @change="emit('instrument', ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="option in INSTRUMENTS" :key="option" :value="option">{{ t(`editor.instruments.${option}`) }}</option>
          </select>
        </label>
        <span class="flex items-center gap-1" role="group" :aria-label="t('editor.transpose')">
          <button
            v-for="shift in TRANSPOSE_STEPS" :key="shift" type="button"
            class="rounded border border-border px-1 text-[11px] leading-4 text-text-dim hover:border-accent1/60 hover:text-text"
            :title="shift < 0 ? t('editor.transposeDown', { n: -shift }) : t('editor.transposeUp', { n: shift })"
            :aria-label="shift < 0 ? t('editor.transposeDown', { n: -shift }) : t('editor.transposeUp', { n: shift })"
            @click="emit('transpose', shift)"
          >{{ shift > 0 ? `+${shift}` : shift }}</button>
        </span>
        <button
          type="button" role="switch" :aria-checked="scratch" :title="t('editor.scratchTitle')"
          class="rounded border px-1.5 text-[11px] leading-4"
          :class="scratch ? 'border-accent1 bg-accent1/10 text-accent1' : 'border-border text-text-dim hover:text-text'"
          @click="toggleScratch"
        >{{ t('editor.scratch') }}</button>
        <button type="button" class="rounded px-1.5 text-sm text-text-dim hover:text-text" :aria-label="t('common.close')" @click="emit('close')">✕</button>
      </span>
    </div>
    <p v-if="scratch" class="rounded-md border border-accent1/40 bg-accent1/10 px-2 py-1 text-[11px] leading-4 text-text">{{ t('editor.scratchHint') }}</p>
    <div class="min-h-0 max-h-[18rem] overflow-auto rounded-md border border-border/60 bg-panel-2/60">
      <div
        ref="gridEl"
        class="relative cursor-crosshair"
        :style="{
          width: widthPx + 'px', height: heightPx + 'px',
          backgroundSize: `${step * PX_PER_SEC}px ${ROW_H}px, ${step * PX_PER_SEC * 4}px ${ROW_H}px, 100% ${ROW_H}px`,
          backgroundImage: 'linear-gradient(to right, var(--color-border) 1px, transparent 1px), linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px)',
        }"
        @click="onGridClick"
      >
        <div
          v-for="(note, index) in shown" :key="index"
          class="absolute z-10 flex items-stretch overflow-hidden rounded-[2px] border border-accent1/70 bg-accent1/70 hover:bg-accent1/90"
          :style="{ left: noteLeft(note.startSec) + 'px', top: noteTop(note.note) + 'px', width: noteWidth(note.durationSec) + 'px', height: ROW_H - 1 + 'px' }"
          :title="`${t('editor.noteMidi')} ${note.note} · ${note.durationSec.toFixed(2)} s`"
          @pointerdown="onNoteDown(index, $event)"
          @dblclick.stop="onNoteDoubleClick(index)"
        >
          <div class="pointer-events-none min-w-0 flex-1"></div>
          <div data-resize="1" class="w-1.5 shrink-0 cursor-ew-resize bg-panel/40"></div>
        </div>
      </div>
    </div>
    <p class="text-[11px] text-text-dim">{{ t('editor.pianoRollHint') }}</p>
  </div>
</template>
