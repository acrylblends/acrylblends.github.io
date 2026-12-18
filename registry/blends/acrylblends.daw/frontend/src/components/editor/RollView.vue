<script setup lang="ts">
/** The falling-note roll: the project's MIDI notes falling onto the twelve pitch classes toward the playhead line. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEditorStore } from '../../stores/editor'
import { ROLL_SLOTS, rollBarsFor, rollItemsFromProject, rollLaneCenter, rollLaneWidth, rollSoundingLanes } from '../../utils/roll'

const emit = defineEmits<{ close: [] }>()
const store = useEditorStore()
const { t } = useI18n()

const WIDTH = 264
const HEIGHT = 168
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

const items = computed(() => rollItemsFromProject(store.project))
const now = computed(() => store.playheadSec)
const bars = computed(() => rollBarsFor(items.value, now.value, WIDTH, HEIGHT))
const sounding = computed(() => rollSoundingLanes(items.value, now.value))
const lanes = computed(() =>
  Array.from({ length: ROLL_SLOTS }, (_, lane) => ({
    lane,
    name: NAMES[lane]!,
    x: lane * rollLaneWidth(WIDTH),
    width: rollLaneWidth(WIDTH),
    center: rollLaneCenter(lane, WIDTH),
  })),
)
</script>

<template>
  <aside
    class="fixed bottom-4 left-4 z-30 w-72 overflow-hidden rounded-lg border border-border bg-panel shadow-xl"
    role="dialog" :aria-label="t('editor.rollTitle')"
  >
    <div class="flex items-center justify-between border-b border-border px-3 py-2">
      <span class="text-xs font-semibold uppercase tracking-wide text-text-dim">{{ t('editor.roll') }}</span>
      <button type="button" class="rounded px-1.5 text-sm text-text-dim hover:text-text" :aria-label="t('common.close')" @click="emit('close')">✕</button>
    </div>
    <div class="p-2">
      <svg :viewBox="`0 0 ${WIDTH} ${HEIGHT + 18}`" class="block h-auto w-full" role="img" :aria-label="t('editor.rollTitle')">
        <g v-for="lane in lanes" :key="lane.lane">
          <rect
            :x="lane.x" y="0" :width="lane.width" :height="HEIGHT"
            :fill="sounding.has(lane.lane) ? 'var(--color-accent1)' : 'transparent'" :fill-opacity="sounding.has(lane.lane) ? 0.16 : 0"
          />
          <line :x1="lane.center" y1="0" :x2="lane.center" :y2="HEIGHT" stroke="var(--color-border)" stroke-width="0.5" />
          <text
            :x="lane.center" :y="HEIGHT + 13" text-anchor="middle" class="fill-current text-[9px]"
            :class="sounding.has(lane.lane) ? 'text-accent1' : 'text-text-dim'"
          >{{ lane.name }}</text>
        </g>
        <rect
          v-for="(bar, index) in bars" :key="index" :x="bar.x" :y="bar.y" :width="bar.width" :height="bar.height" rx="2"
          :fill="bar.sounding ? 'var(--color-accent1)' : 'var(--color-accent2, var(--color-accent1))'" :fill-opacity="bar.sounding ? 0.95 : 0.45"
        />
        <line x1="0" :y1="HEIGHT" :x2="WIDTH" :y2="HEIGHT" stroke="var(--color-accent1)" stroke-width="1.5" />
      </svg>
      <p class="mt-1 text-[11px] leading-4 text-text-dim">{{ t('editor.rollHint') }}</p>
    </div>
  </aside>
</template>
