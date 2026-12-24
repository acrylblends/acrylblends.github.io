<script setup lang="ts">
// The Harmony workspace: our own generated chord & progression pack (all 22 chord qualities on the 12 roots; the
// progressions the seven modes of the major family build from their own triads) on the shared harmony engine. Play
// a chord or a progression with the studio's piano, build a progression in the tray, and take it to the editor.
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { pianoKey, playPianoNotes, type PianoPlayback } from '../../audio/pianoSynth'
import type { MidiNote } from '../../audio/midiParse'
import { KEY_NAMES, PACK_MODES, chordPack, progressionPack, type PackChord, type PackProgression } from '../../utils/harmonyPack'

const { t } = useI18n()

const root = ref(1)
const modeIndex = ref(0)
const chordQuery = ref('')
const progQuery = ref('')
const bars = ref<3 | 4>(4)
const startOnTonic = ref(true)
const progLimit = ref(60)

const mode = computed(() => PACK_MODES[modeIndex.value] ?? PACK_MODES[0]!)
const chords = computed(() => chordPack(undefined, chordQuery.value))
const pack = computed(() => progressionPack(root.value, mode.value.id, {
  bars: bars.value,
  startOnTonic: startOnTonic.value,
  query: progQuery.value,
  limit: progLimit.value,
}))

const BPM = 120
const barSec = (60 / BPM) * 4

/** Pitch-class numbers (1–12) as MIDI notes in the octave around middle C (1 → 60 = C4). */
const midiOf = (numbers: number[]): number[] => numbers.map((n) => 60 + ((n - 1) % 12))

interface TrayChord {
  name: string
  roman: string
  numbers: number[]
}
const tray = ref<TrayChord[]>([])

let playback: PianoPlayback | null = null
const playing = ref(false)
function stop(): void {
  playback?.stop()
  playback = null
  playing.value = false
}
function preview(numbers: number[]): void {
  stop()
  for (const note of midiOf(numbers)) pianoKey(note, 90)
}
function notesOf(chords: number[][]): MidiNote[] {
  const notes: MidiNote[] = []
  chords.forEach((numbers, index) => {
    const start = index * barSec
    for (const note of midiOf(numbers)) notes.push({ note, startSec: start, durationSec: barSec * 0.92, velocity: 80, channel: 1 })
    // the root an octave lower, for weight
    notes.push({ note: 48 + (((numbers[0] ?? 1) - 1) % 12), startSec: start, durationSec: barSec * 0.92, velocity: 70, channel: 1 })
  })
  return notes
}
function play(chords: number[][]): void {
  stop()
  if (chords.length === 0) return
  playing.value = true
  playback = playPianoNotes(notesOf(chords), 0, () => { playing.value = false; playback = null })
}
function playChord(chord: PackChord): void {
  stop()
  preview(chord.numbers)
}
function addChord(chord: PackChord): void {
  tray.value = [...tray.value, { name: chord.name, roman: '', numbers: chord.numbers }]
  preview(chord.numbers)
}
function playPack(prog: PackProgression): void {
  play(prog.numbers)
}
function usePack(prog: PackProgression): void {
  stop()
  tray.value = prog.names.map((name, i) => ({ name, roman: prog.romans[i] ?? '', numbers: prog.numbers[i] ?? [] }))
}
function removeTray(index: number): void {
  tray.value = tray.value.filter((_, i) => i !== index)
}
function clearTray(): void {
  stop()
  tray.value = []
}
function playTray(): void {
  play(tray.value.map((item) => item.numbers))
}
const trayValid = computed(() => tray.value.length > 0)
onBeforeUnmount(stop)
</script>

<template>
  <div class="space-y-5">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold text-text">{{ t('harmony.title') }}</h1>
        <p class="mt-1 max-w-3xl text-sm leading-6 text-text-dim">{{ t('harmony.subtitle') }}</p>
      </div>
      <router-link to="/editor" class="rounded-lg border border-border px-3 py-1.5 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text">{{ t('harmony.toEditor') }}</router-link>
    </header>

    <!-- Key and mode -->
    <section class="rounded-xl border border-border bg-panel p-4">
      <div class="flex flex-wrap items-start gap-x-8 gap-y-4">
        <div>
          <p class="mb-1.5 text-xs font-semibold text-text-dim">{{ t('harmony.key') }}</p>
          <div class="flex flex-wrap gap-1" role="group" :aria-label="t('harmony.key')">
            <button
              v-for="(name, i) in KEY_NAMES" :key="name" type="button"
              class="min-w-9 rounded-md border px-2 py-1 text-xs transition-colors"
              :class="root === i + 1 ? 'border-accent1 bg-accent1/15 font-semibold text-text' : 'border-border text-text-dim hover:bg-panel-2 hover:text-text'"
              :aria-pressed="root === i + 1" @click="root = i + 1"
            >{{ name }}</button>
          </div>
        </div>
        <div>
          <p class="mb-1.5 text-xs font-semibold text-text-dim">{{ t('harmony.mode') }}</p>
          <div class="flex flex-wrap gap-1" role="group" :aria-label="t('harmony.mode')">
            <button
              v-for="(m, i) in PACK_MODES" :key="m.id" type="button"
              class="rounded-md border px-2.5 py-1 text-xs transition-colors"
              :class="modeIndex === i ? 'border-accent1 bg-accent1/15 font-semibold text-text' : 'border-border text-text-dim hover:bg-panel-2 hover:text-text'"
              :aria-pressed="modeIndex === i" @click="modeIndex = i"
            >{{ m.name }}</button>
          </div>
        </div>
      </div>
    </section>

    <div class="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
      <div class="space-y-5">
        <!-- The progression tray -->
        <section class="rounded-xl border border-border bg-panel p-4">
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-semibold text-text">{{ t('harmony.progression') }}</h2>
            <div class="flex items-center gap-1.5">
              <button
                type="button" class="rounded-lg border border-accent1 px-3 py-1 text-xs font-medium text-text transition-colors hover:bg-accent1/10 disabled:opacity-40"
                :disabled="!trayValid && !playing" @click="playing ? stop() : playTray()"
              >{{ playing ? t('harmony.stop') : t('harmony.play') }}</button>
              <button
                type="button" class="rounded-lg border border-border px-3 py-1 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text disabled:opacity-40"
                :disabled="!trayValid" @click="clearTray"
              >{{ t('harmony.clear') }}</button>
            </div>
          </div>
          <div v-if="tray.length === 0" class="py-3 text-xs text-text-dim">{{ t('harmony.emptyProgression') }}</div>
          <div v-else class="flex flex-wrap gap-1.5" :aria-label="t('harmony.progression')">
            <span v-for="(item, i) in tray" :key="i" class="inline-flex items-center gap-1 rounded-md border border-border bg-panel-2 px-2 py-1 text-xs">
              <b class="font-semibold text-text">{{ item.name }}</b>
              <span v-if="item.roman" class="text-text-dim">{{ item.roman }}</span>
              <button type="button" class="ms-0.5 rounded px-1 text-text-dim transition-colors hover:text-text" :aria-label="t('harmony.remove')" @click="removeTray(i)">✕</button>
            </span>
          </div>
        </section>

        <!-- The chord pack -->
        <section class="rounded-xl border border-border bg-panel p-4">
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-semibold text-text">{{ t('harmony.chordPack') }}</h2>
            <input
              v-model="chordQuery" type="search" :placeholder="t('harmony.searchChords')" :aria-label="t('harmony.searchChords')"
              class="w-44 rounded-md border border-border bg-panel-2 px-2 py-1 text-xs text-text placeholder:text-text-dim"
            />
          </div>
          <p class="mb-2 text-[11px] leading-4 text-text-dim">{{ t('harmony.chordPackCount', { count: chords.length }) }}</p>
          <div class="max-h-80 overflow-auto pe-1">
            <div v-if="chords.length === 0" class="py-3 text-xs text-text-dim">{{ t('harmony.noChords') }}</div>
            <div v-else class="flex flex-wrap gap-1.5">
              <span v-for="chord in chords" :key="chord.name" class="inline-flex items-center overflow-hidden rounded-md border border-border text-xs">
                <button type="button" class="flex items-baseline gap-1.5 px-2 py-1 transition-colors hover:bg-panel-2" :title="t('harmony.playChord')" @click="playChord(chord)">
                  <span class="font-medium text-text">{{ chord.name }}</span>
                  <span class="text-[10px] tabular-nums text-text-dim">{{ chord.numbers.join('·') }}</span>
                </button>
                <button type="button" class="border-s border-border px-1.5 py-1 text-text-dim transition-colors hover:bg-accent1/10 hover:text-text" :title="t('harmony.addChord')" :aria-label="`${t('harmony.addChord')} ${chord.name}`" @click="addChord(chord)">+</button>
              </span>
            </div>
          </div>
        </section>
      </div>

      <!-- The progression pack -->
      <section class="rounded-xl border border-border bg-panel p-4">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-text">{{ t('harmony.progressionPack') }}</h2>
          <div class="flex items-center gap-2">
            <div class="flex overflow-hidden rounded-md border border-border text-xs" role="group" :aria-label="t('harmony.bars')">
              <button type="button" class="px-2 py-1 transition-colors" :class="bars === 3 ? 'bg-accent1/15 font-semibold text-text' : 'text-text-dim hover:bg-panel-2'" :aria-pressed="bars === 3" @click="bars = 3">3</button>
              <button type="button" class="border-s border-border px-2 py-1 transition-colors" :class="bars === 4 ? 'bg-accent1/15 font-semibold text-text' : 'text-text-dim hover:bg-panel-2'" :aria-pressed="bars === 4" @click="bars = 4">4</button>
            </div>
            <label class="flex items-center gap-1.5 text-xs text-text-dim">
              <input v-model="startOnTonic" type="checkbox" /> {{ t('harmony.startOnTonic') }}
            </label>
          </div>
        </div>
        <div class="mb-2 flex flex-wrap items-center gap-2">
          <input
            v-model="progQuery" type="search" :placeholder="t('harmony.searchProgressions')" :aria-label="t('harmony.searchProgressions')"
            class="w-52 rounded-md border border-border bg-panel-2 px-2 py-1 text-xs text-text placeholder:text-text-dim"
          />
          <span class="text-[11px] text-text-dim">{{ t('harmony.packCount', { shown: pack.items.length, total: pack.total }) }}</span>
        </div>
        <div v-if="pack.items.length === 0" class="py-3 text-xs text-text-dim">{{ t('harmony.noProgressions') }}</div>
        <div v-else class="max-h-[30rem] space-y-1 overflow-auto pe-1">
          <div v-for="prog in pack.items" :key="prog.id" class="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5 text-xs">
            <button type="button" class="rounded-md border border-border px-1.5 py-0.5 text-text-dim transition-colors hover:bg-panel-2 hover:text-text" :title="t('harmony.play')" :aria-label="`${t('harmony.play')} ${prog.romans.join(' ')}`" @click="playPack(prog)">▶</button>
            <div class="min-w-0 flex-1">
              <span class="font-semibold text-text">{{ prog.romans.join(' · ') }}</span>
              <span class="ms-2 text-text-dim">{{ prog.names.join(' ') }}</span>
            </div>
            <button type="button" class="shrink-0 rounded-md border border-border px-2 py-0.5 text-text-dim transition-colors hover:bg-accent1/10 hover:text-text" @click="usePack(prog)">{{ t('harmony.use') }}</button>
          </div>
        </div>
        <div v-if="pack.items.length < pack.total && pack.items.length >= progLimit" class="mt-2">
          <button type="button" class="rounded-lg border border-border px-3 py-1 text-xs text-text-dim transition-colors hover:bg-panel-2 hover:text-text" @click="progLimit += 60">{{ t('harmony.showMore') }}</button>
        </div>
      </section>
    </div>

    <p class="text-[11px] leading-5 text-text-dim">{{ t('harmony.about') }}</p>
  </div>
</template>
