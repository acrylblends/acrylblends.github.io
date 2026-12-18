<script setup lang="ts">
/**
 * The theory drawer: the project's key and chord per bar (the original analysis, passed in), plus two harmony
 * panels ported from ACRYL Composer — the circle of fifths (pick a key, read its scale, chords and modes) and
 * Identify (click the notes of a chord, or type a chord symbol, and read what it is, the keys it fits and the
 * scales that contain it). Everything comes from the harmony engine at /api/harmony.
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  project: unknown
  analysis: { key: { name: string; mode: string; score: number } | null; bars: { bar: number; symbol: string | null; roman: string | null }[]; notes: number; bpm: number } | null
  loading: boolean
  error: string
}>()
const emit = defineEmits<{ close: []; refresh: [] }>()
const { t } = useI18n()

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
const nameOf = (n: number): string => NAMES[(((n - 1) % 12) + 12) % 12]!

type Tab = 'project' | 'circle' | 'identify'
const tab = ref<Tab>('project')

// ---- the circle of fifths ----
interface KeyChord { degree: number; roman: string; root: number; name: string; numbers: number[]; relative: number[]; function: string }
interface KeyView {
  root: number
  scale: { id: string; name: string }
  numbers: number[]
  shape: string
  pattern: string
  parent: { root: number; id: string; label: string } | null
  relative: { minor: number | null; major: number | null }
  circle: number[]
  triads: KeyChord[]
  sevenths: KeyChord[]
  modes: { roman: string; root: number; name: string; parent: { root: number; label: string } | null }[]
}
const root = ref(1)
const mode = ref<'major' | 'minor'>('major')
const keyView = ref<KeyView | null>(null)
const keyLoading = ref(false)
const keyError = ref('')

async function loadKey(): Promise<void> {
  keyLoading.value = true
  keyError.value = ''
  try {
    const response = await fetch(`/api/harmony/key?root=${root.value}&mode=${mode.value}`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    keyView.value = (await response.json()) as KeyView
  } catch (e) {
    keyError.value = e instanceof Error ? e.message : String(e)
  } finally {
    keyLoading.value = false
  }
}
function pickKey(majorRoot: number, which: 'major' | 'minor'): void {
  mode.value = which
  root.value = which === 'major' ? majorRoot : (((majorRoot - 1 - 3 + 12) % 12) + 1)
  void loadKey()
}

function polar(cx: number, cy: number, r: number, angle: number): [number, number] {
  const a = ((angle - 90) * Math.PI) / 180
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
}
function sector(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const [x0, y0] = polar(cx, cy, r1, a0)
  const [x1, y1] = polar(cx, cy, r1, a1)
  const [x2, y2] = polar(cx, cy, r0, a1)
  const [x3, y3] = polar(cx, cy, r0, a0)
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r1} ${r1} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} A${r0} ${r0} 0 0 0 ${x3.toFixed(1)} ${y3.toFixed(1)} Z`
}
const wheel = computed(() => {
  const circle = keyView.value?.circle ?? [1, 8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6]
  return circle.map((majorRoot, index) => {
    const minorRoot = (((majorRoot - 1 - 3 + 12) % 12) + 1)
    const a0 = index * 30
    const a1 = a0 + 30
    const mid = a0 + 15
    return {
      majorRoot,
      minorRoot,
      major: nameOf(majorRoot),
      minor: nameOf(minorRoot),
      outer: sector(120, 120, 70, 104, a0, a1),
      inner: sector(120, 120, 40, 66, a0, a1),
      outerLabel: polar(120, 120, 87, mid),
      innerLabel: polar(120, 120, 53, mid),
      majorSelected: mode.value === 'major' && root.value === majorRoot,
      minorSelected: mode.value === 'minor' && root.value === minorRoot,
    }
  })
})

// ---- identify ----
interface IdentifyView {
  numbers: number[]
  chords: { root: number; name: string; relative: number[] }[]
  keys: { root: number; mode: string; scale: string; score: number; romans: string[]; outside: number }[]
}
interface ScaleRow { root: number; name: string; id: string; parent: { root: number; label: string } | null }
const picked = ref<number[]>([])
const identifyView = ref<IdentifyView | null>(null)
const identifyScales = ref<ScaleRow[] | null>(null)
const identifyError = ref('')
const symbol = ref('')
const symbolView = ref<{ name: string; numbers: number[] } | null>(null)
const symbolError = ref('')

async function scalesFor(numbers: number[], sameRoot?: number): Promise<ScaleRow[] | null> {
  const query = `numbers=${numbers.join(',')}${sameRoot === undefined ? '' : `&root=${sameRoot}`}`
  try {
    const response = await fetch(`/api/harmony/scales-for?${query}`)
    if (!response.ok) return null
    return ((await response.json()) as { scales?: ScaleRow[] }).scales ?? null
  } catch {
    return null
  }
}
async function identify(): Promise<void> {
  identifyError.value = ''
  symbolError.value = ''
  symbolView.value = null
  if (picked.value.length === 0) {
    identifyView.value = null
    identifyScales.value = null
    return
  }
  const numbers = [...picked.value].sort((a, b) => a - b)
  try {
    const response = await fetch(`/api/harmony/identify?numbers=${numbers.join(',')}`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    identifyView.value = (await response.json()) as IdentifyView
    identifyScales.value = await scalesFor(numbers, numbers[0])
  } catch (e) {
    identifyError.value = e instanceof Error ? e.message : String(e)
  }
}
function toggleNote(n: number): void {
  const index = picked.value.indexOf(n)
  if (index >= 0) picked.value.splice(index, 1)
  else picked.value.push(n)
  void identify()
}
async function lookupSymbol(): Promise<void> {
  const text = symbol.value.trim()
  symbolError.value = ''
  symbolView.value = null
  if (text === '') return
  try {
    const response = await fetch(`/api/harmony/chord?symbol=${encodeURIComponent(text)}`)
    const body = (await response.json().catch(() => ({}))) as { name?: string; numbers?: number[]; error?: string; symbol?: string }
    if (!response.ok || !body.numbers) {
      symbolError.value = body.error ?? `HTTP ${response.status}`
      return
    }
    symbolView.value = { name: body.name ?? body.symbol ?? text, numbers: body.numbers }
    identifyScales.value = await scalesFor(body.numbers)
  } catch (e) {
    symbolError.value = e instanceof Error ? e.message : String(e)
  }
}

watch(tab, (next) => {
  if (next === 'circle' && keyView.value === null) void loadKey()
})
watch(() => props.project !== undefined, () => {
  // a project change while Identify is open: keep the picked notes, nothing to refetch
})
</script>

<template>
  <aside
    class="fixed bottom-4 right-4 top-24 z-40 flex w-[26rem] max-w-[94vw] flex-col overflow-hidden rounded-lg border border-border bg-panel shadow-xl"
    role="dialog" :aria-label="t('editor.theory')"
  >
    <div class="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
      <div class="seg" role="tablist" :aria-label="t('editor.theory')">
        <button type="button" role="tab" :aria-selected="tab === 'project'" :class="tab === 'project' ? 'bg-accent1/15 text-text' : ''" @click="tab = 'project'">{{ t('editor.theoryTabProject') }}</button>
        <button type="button" role="tab" :aria-selected="tab === 'circle'" :class="tab === 'circle' ? 'bg-accent1/15 text-text' : ''" @click="tab = 'circle'">{{ t('editor.theoryTabCircle') }}</button>
        <button type="button" role="tab" :aria-selected="tab === 'identify'" :class="tab === 'identify' ? 'bg-accent1/15 text-text' : ''" @click="tab = 'identify'">{{ t('editor.theoryTabIdentify') }}</button>
      </div>
      <span class="flex items-center gap-1">
        <button
          v-if="tab === 'project'" type="button" class="rounded px-1.5 text-sm text-text-dim hover:text-text"
          :title="t('editor.theoryRefresh')" :aria-label="t('editor.theoryRefresh')" @click="emit('refresh')"
        >↻</button>
        <button type="button" class="rounded px-1.5 text-sm text-text-dim hover:text-text" :aria-label="t('common.close')" @click="emit('close')">✕</button>
      </span>
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto px-3 py-2">
      <!-- Project: the key and the chord of each bar, from the project's own notes -->
      <template v-if="tab === 'project'">
        <p v-if="props.loading" class="text-xs text-text-dim">{{ t('common.loading') }}</p>
        <p v-else-if="props.error" class="text-xs text-status-failed">{{ props.error }}</p>
        <template v-else-if="props.analysis">
          <p v-if="props.analysis.key" class="text-sm font-semibold text-text">
            {{ props.analysis.key.name }} {{ props.analysis.key.mode }}
            <span class="ms-1 text-[11px] font-normal text-text-dim">fit {{ Math.round(props.analysis.key.score * 100) }}%</span>
          </p>
          <p v-else class="text-xs text-text-dim">{{ t('editor.theoryNoKey') }}</p>
          <p class="mt-1 text-[11px] text-text-dim">{{ props.analysis.notes }} notes · {{ props.analysis.bpm }} BPM</p>
          <ol class="mt-3 space-y-1">
            <li v-for="bar in props.analysis.bars" :key="bar.bar" class="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-panel-2/60 px-2 py-1.5 text-xs">
              <span class="text-text-dim">{{ bar.bar }}</span>
              <span class="font-medium text-text">{{ bar.symbol ?? '—' }}</span>
              <span class="text-accent1-text">{{ bar.roman ?? '' }}</span>
            </li>
          </ol>
        </template>
        <p v-else class="text-xs text-text-dim">{{ t('editor.theoryNoKey') }}</p>
      </template>

      <!-- Circle of fifths: pick a key, read its scale, chords and modes -->
      <template v-else-if="tab === 'circle'">
        <p class="mb-1 text-[11px] leading-4 text-text-dim">{{ t('editor.theoryCircleHint') }}</p>
        <div class="flex justify-center">
          <svg viewBox="0 0 240 240" class="h-[13.5rem] w-[13.5rem]" role="group" :aria-label="t('editor.theoryTabCircle')">
            <g v-for="seg in wheel" :key="seg.majorRoot">
              <path
                :d="seg.outer" class="cursor-pointer" :fill="seg.majorSelected ? 'var(--color-accent1)' : 'var(--color-panel-2)'" :fill-opacity="seg.majorSelected ? 0.35 : 1"
                stroke="var(--color-border)" stroke-width="1" @click="pickKey(seg.majorRoot, 'major')"
              >
                <title>{{ seg.major }} major</title>
              </path>
              <path
                :d="seg.inner" class="cursor-pointer" :fill="seg.minorSelected ? 'var(--color-accent1)' : 'var(--color-panel-2)'" :fill-opacity="seg.minorSelected ? 0.35 : 1"
                stroke="var(--color-border)" stroke-width="1" @click="pickKey(seg.majorRoot, 'minor')"
              >
                <title>{{ seg.minor }} minor</title>
              </path>
              <text :x="seg.outerLabel[0]" :y="seg.outerLabel[1]" text-anchor="middle" dominant-baseline="middle" class="pointer-events-none fill-current text-[10px] font-semibold text-text">{{ seg.major }}</text>
              <text :x="seg.innerLabel[0]" :y="seg.innerLabel[1]" text-anchor="middle" dominant-baseline="middle" class="pointer-events-none fill-current text-[9px] text-text-dim">{{ seg.minor }}</text>
            </g>
            <text x="120" y="118" text-anchor="middle" class="fill-current text-[13px] font-semibold text-text">{{ nameOf(root) }}</text>
            <text x="120" y="133" text-anchor="middle" class="fill-current text-[10px] text-text-dim">{{ nameOf(root) }} {{ mode }}</text>
          </svg>
        </div>
        <p v-if="keyLoading" class="text-xs text-text-dim">{{ t('common.loading') }}</p>
        <p v-else-if="keyError" class="text-xs text-status-failed">{{ keyError }}</p>
        <template v-else-if="keyView">
          <div class="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <span class="rounded-md border border-border bg-panel-2 px-2 py-1 font-medium text-text">{{ nameOf(keyView.root) }} · {{ keyView.scale.name }}</span>
            <span class="font-mono text-[11px] text-text-dim">{{ keyView.numbers.join(' ') }}</span>
            <span class="text-[11px] text-text-dim">{{ keyView.pattern }}</span>
          </div>
          <p v-if="keyView.parent" class="mt-1 text-[11px] text-text-dim">{{ t('editor.theoryParent') }}: {{ keyView.parent.label }}</p>
          <p class="mt-3 text-[10px] font-semibold uppercase tracking-wide text-text-dim">{{ t('editor.theoryTriads') }}</p>
          <div class="mt-1 flex flex-wrap gap-1">
            <span v-for="chord in keyView.triads" :key="chord.roman" class="rounded border border-border/70 bg-panel-2/60 px-1.5 py-0.5 text-[11px] text-text" :title="`${chord.name} · ${chord.numbers.join(' ')}`">
              <span class="text-accent1-text">{{ chord.roman }}</span> {{ chord.name }}
            </span>
          </div>
          <p class="mt-3 text-[10px] font-semibold uppercase tracking-wide text-text-dim">{{ t('editor.theorySevenths') }}</p>
          <div class="mt-1 flex flex-wrap gap-1">
            <span v-for="chord in keyView.sevenths" :key="chord.roman" class="rounded border border-border/70 bg-panel-2/60 px-1.5 py-0.5 text-[11px] text-text" :title="`${chord.name} · ${chord.numbers.join(' ')}`">
              <span class="text-accent1-text">{{ chord.roman }}</span> {{ chord.name }}
            </span>
          </div>
          <p class="mt-3 text-[10px] font-semibold uppercase tracking-wide text-text-dim">{{ t('editor.theoryModes') }}</p>
          <ul class="mt-1 space-y-0.5">
            <li v-for="m in keyView.modes" :key="m.roman" class="flex items-center justify-between gap-2 text-[11px] text-text">
              <span><span class="text-accent1-text">{{ m.roman }}</span> {{ m.name }} on {{ nameOf(m.root) }}</span>
              <span class="text-text-dim">{{ m.parent?.label ?? '' }}</span>
            </li>
          </ul>
        </template>
      </template>

      <!-- Identify: notes or a chord symbol in, chord, keys and scales out -->
      <template v-else>
        <p class="text-[11px] leading-4 text-text-dim">{{ t('editor.theoryIdentifyHint') }}</p>
        <div class="mt-2 grid grid-cols-6 gap-1">
          <button
            v-for="n in 12" :key="n" type="button"
            class="rounded border px-1 py-1.5 text-[11px] font-medium transition-colors"
            :class="picked.includes(n) ? 'border-accent1 bg-accent1/15 text-text' : 'border-border bg-panel-2/60 text-text-dim hover:text-text'"
            :aria-pressed="picked.includes(n)" @click="toggleNote(n)"
          >{{ nameOf(n) }}</button>
        </div>
        <div class="mt-3 flex items-center gap-2">
          <input
            v-model="symbol" type="text" spellcheck="false" :placeholder="t('editor.theoryChordPlaceholder')"
            class="min-w-0 flex-1 rounded-md border border-border bg-panel-2 px-2 py-1 text-xs text-text outline-none focus:border-accent1"
            @keydown.enter.prevent="lookupSymbol"
          />
          <button type="button" class="rounded-md border border-border px-2 py-1 text-xs text-text hover:bg-panel-2" @click="lookupSymbol">{{ t('editor.theoryLookup') }}</button>
        </div>
        <p v-if="identifyError" class="mt-2 text-xs text-status-failed">{{ identifyError }}</p>
        <p v-if="symbolError" class="mt-2 text-xs text-status-failed">{{ symbolError }}</p>
        <template v-if="identifyView || symbolView">
          <p class="mt-3 text-[10px] font-semibold uppercase tracking-wide text-text-dim">{{ t('editor.theoryChord') }}</p>
          <div class="mt-1 flex flex-wrap gap-1">
            <template v-if="identifyView">
              <span v-for="chord in identifyView.chords" :key="chord.name" class="rounded border border-border/70 bg-panel-2/60 px-1.5 py-0.5 text-[11px] text-text">
                <span class="font-medium">{{ chord.name }}</span> <span class="font-mono text-[10px] text-text-dim">{{ chord.relative.join(' ') }}</span>
              </span>
              <span v-if="identifyView.chords.length === 0" class="text-[11px] text-text-dim">{{ t('editor.theoryNoChord') }}</span>
            </template>
            <span v-else-if="symbolView" class="rounded border border-border/70 bg-panel-2/60 px-1.5 py-0.5 text-[11px] text-text">
              <span class="font-medium">{{ symbolView.name }}</span> <span class="font-mono text-[10px] text-text-dim">{{ symbolView.numbers.join(' ') }}</span>
            </span>
          </div>
          <template v-if="identifyView">
            <p class="mt-3 text-[10px] font-semibold uppercase tracking-wide text-text-dim">{{ t('editor.theoryKeys') }}</p>
            <ul class="mt-1 space-y-0.5">
              <li v-for="k in identifyView.keys.slice(0, 6)" :key="`${k.root}-${k.mode}`" class="flex items-center justify-between gap-2 text-[11px] text-text">
                <span><span class="font-medium">{{ nameOf(k.root) }} {{ k.mode }}</span> <span class="text-text-dim">{{ k.scale }}</span></span>
                <span class="font-mono text-[10px] text-text-dim">{{ k.romans.join(' ') }}</span>
              </li>
            </ul>
          </template>
        </template>
        <template v-if="identifyScales">
          <p class="mt-3 text-[10px] font-semibold uppercase tracking-wide text-text-dim">{{ t('editor.theoryScales') }}</p>
          <ul class="mt-1 space-y-0.5">
            <li v-for="scale in identifyScales.slice(0, 10)" :key="scale.id" class="flex items-center justify-between gap-2 text-[11px] text-text">
              <span>{{ nameOf(scale.root) }} · {{ scale.name }}</span>
              <span class="text-[10px] text-text-dim">{{ scale.parent?.label ?? '' }}</span>
            </li>
          </ul>
        </template>
      </template>
    </div>
  </aside>
</template>
