<script setup lang="ts">
// The stored request of a take: what the engine was asked, field by field — the record the job and the saved track
// keep. Read-only; shown from the take's row.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Take } from '../../composables/useTakes'
import { ENGINE_SHORT } from '../../composables/useTakes'
import { formatDayTime } from '../../composables/formatCreated'

const props = defineProps<{ take: Take | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

interface Field { key: string; value: string }

function show(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
}

const fields = computed<Field[]>(() => {
  const params = (props.take?.params ?? {}) as Record<string, unknown>
  return Object.entries(params)
    .filter(([key]) => !['lyrics', 'prompt', 'style'].includes(key))
    .filter(([, value]) => show(value) !== '')
    .map(([key, value]) => ({ key, value: show(value) }))
    .sort((a, b) => a.key.localeCompare(b.key))
})

const written = computed(() => {
  if (!props.take) return []
  const rows: Field[] = [
    { key: t('create.request.engine'), value: ENGINE_SHORT[props.take.engine] ?? props.take.engine },
    { key: t('create.request.heading'), value: props.take.title },
  ]
  if (props.take.style) rows.push({ key: t('create.request.style'), value: props.take.style })
  if (props.take.seed !== null) rows.push({ key: t('create.request.seed'), value: String(props.take.seed) })
  if (props.take.durationSec !== null) rows.push({ key: t('create.request.length'), value: `${props.take.durationSec.toFixed(2)} s` })
  rows.push({ key: t('create.request.made'), value: formatDayTime(props.take.createdAt).full })
  return rows
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="take"
      class="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog" aria-modal="true" :aria-label="t('create.request.heading')"
      @click.self="emit('close')"
    >
      <div class="flex max-h-[80vh] w-[min(94vw,44rem)] flex-col overflow-hidden rounded-xl border border-border bg-panel shadow-2xl">
        <div class="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <h2 class="truncate text-base font-semibold text-text">{{ t('create.request.heading') }} · {{ take.title }}</h2>
          <button type="button" class="rounded px-1.5 text-sm text-text-dim hover:text-text" :aria-label="t('common.close')" @click="emit('close')">✕</button>
        </div>
        <div class="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3 text-sm">
          <dl class="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 gap-y-1">
            <template v-for="row in written" :key="row.key">
              <dt class="text-xs text-text-dim">{{ row.key }}</dt>
              <dd class="min-w-0 break-words">{{ row.value }}</dd>
            </template>
          </dl>
          <details v-if="take.lyrics" class="rounded-lg border border-border/60 bg-panel-2/40 px-3 py-2">
            <summary class="cursor-pointer text-xs text-text-dim">{{ t('create.request.lyrics') }}</summary>
            <pre class="mt-2 whitespace-pre-wrap break-words font-sans text-xs text-text">{{ take.lyrics }}</pre>
          </details>
          <div>
            <h3 class="text-xs font-semibold uppercase tracking-wide text-text-dim">{{ t('create.request.fields') }}</h3>
            <p v-if="fields.length === 0" class="mt-1 text-xs text-text-dim">{{ t('create.request.empty') }}</p>
            <dl v-else class="mt-2 grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)] gap-x-3 gap-y-1">
              <template v-for="row in fields" :key="row.key">
                <dt class="truncate font-mono text-[11px] text-text-dim" :title="row.key">{{ row.key }}</dt>
                <dd class="min-w-0 break-words font-mono text-[11px] text-text">{{ row.value }}</dd>
              </template>
            </dl>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
