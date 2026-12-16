<script setup lang="ts">
// The Prompt history dialog: what was asked of each engine, newest first; search by text, filter by engine, and put a
// prompt back into its form (the engine's own insert) or copy it.
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { listPrompts, type PromptRow } from '../../api/prompts'
import { ENGINE_SHORT } from '../../composables/useTakes'
import type { ModelId } from '../../types'
import { formatDayTime } from '../../composables/formatCreated'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; use: [engine: string, prompt: string] }>()
const { t } = useI18n()

const ENGINES: ModelId[] = ['ace_step', 'yue2', 'stable_audio', 'ace_music']
const rows = ref<PromptRow[]>([])
const loading = ref(false)
const error = ref('')
const query = ref('')
const engine = ref<'all' | ModelId>('all')
const copied = ref('')

watch(() => props.open, async (open) => {
  if (!open) return
  loading.value = true
  error.value = ''
  try {
    rows.value = await listPrompts()
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}, { immediate: true })

const shown = computed(() => rows.value.filter((r) =>
  (engine.value === 'all' || r.engine === engine.value)
  && (query.value.trim() === '' || r.prompt.toLowerCase().includes(query.value.trim().toLowerCase())),
))
const labelOf = (id: string): string => ENGINE_SHORT[id as ModelId] ?? id
async function copy(prompt: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(prompt)
    copied.value = prompt
    setTimeout(() => { if (copied.value === prompt) copied.value = '' }, 1500)
  } catch {
    // clipboard blocked: nothing to do
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog" aria-modal="true" :aria-label="t('create.promptHistoryTitle')"
      @click.self="emit('close')"
    >
      <div class="flex max-h-[80vh] w-[min(94vw,52rem)] flex-col overflow-hidden rounded-xl border border-border bg-panel shadow-2xl">
        <div class="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 class="text-base font-semibold text-text">{{ t('create.promptHistoryTitle') }}</h2>
          <button type="button" class="rounded px-1.5 text-sm text-text-dim hover:text-text" :aria-label="t('common.close')" @click="emit('close')">✕</button>
        </div>
        <div class="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
          <input
            v-model="query" type="search" :placeholder="t('create.promptHistorySearch')" :aria-label="t('create.promptHistorySearch')"
            class="min-w-0 flex-1 rounded-lg border border-border bg-panel-2 px-2.5 py-1.5 text-sm text-text outline-none focus:border-accent1"
          />
          <select v-model="engine" class="rounded-lg border border-border bg-panel-2 px-2 py-1.5 text-xs text-text" :aria-label="t('create.promptHistoryEngine')">
            <option value="all">{{ t('create.promptHistoryAllEngines') }}</option>
            <option v-for="e in ENGINES" :key="e" :value="e">{{ ENGINE_SHORT[e] }}</option>
          </select>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto px-4 py-2">
          <p v-if="loading" class="py-6 text-center text-xs text-text-dim">{{ t('common.loading') }}</p>
          <p v-else-if="error" class="py-4 text-xs text-status-failed">{{ error }}</p>
          <p v-else-if="shown.length === 0" class="py-8 text-center text-sm text-text-dim">{{ rows.length === 0 ? t('create.promptHistoryEmpty') : t('create.promptHistoryNoMatch') }}</p>
          <ul v-else class="space-y-1.5">
            <li v-for="row in shown" :key="row.id" class="flex items-start gap-3 rounded-lg border border-border/60 bg-panel-2/50 px-3 py-2">
              <div class="min-w-0 flex-1">
                <p class="whitespace-pre-wrap break-words text-sm text-text">{{ row.prompt }}</p>
                <p class="mt-0.5 text-[11px] text-text-dim">{{ labelOf(row.engine) }} · {{ formatDayTime(new Date(row.created_at).getTime()).full }}</p>
              </div>
              <div class="flex shrink-0 items-center gap-1.5">
                <button type="button" class="rounded-md border border-accent1/60 px-2 py-1 text-xs text-accent1-text hover:bg-accent1/10" @click="emit('use', row.engine, row.prompt)">{{ t('create.promptHistoryUse') }}</button>
                <button type="button" class="rounded-md border border-border px-2 py-1 text-xs text-text-dim hover:text-text" @click="copy(row.prompt)">{{ copied === row.prompt ? t('create.promptHistoryCopied') : t('create.promptHistoryCopy') }}</button>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </Teleport>
</template>
