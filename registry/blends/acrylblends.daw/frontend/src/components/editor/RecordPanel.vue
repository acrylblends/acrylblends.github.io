<script setup lang="ts">
/**
 * The take recorder: the microphone's input recorded through the shared AudioContext (a silent ScriptProcessor tap),
 * encoded to WAV with the studio's own encoder, uploaded to the library and handed to the editor as a take: where
 * the playhead was when recording began, and how long it ran. Playback can start with the recording.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getSharedAudioCtx } from '../../composables/audioPlayback'
import { encodeWavBytes } from '../../audio/wavBytes'
import { uploadTrack } from '../../api/tracks'
import { concatRecordedChunks, recordedSeconds, takeFileName } from '../../utils/recording'

const props = defineProps<{
  lanes: { id: string; name: string }[]
  defaultLaneId?: string | null
  playhead: () => number
  startPlayback?: () => void
  takeName: (laneId: string) => string
}>()
const emit = defineEmits<{ close: []; take: [{ url: string; name: string; startSec: number; durationSec: number; laneId: string }] }>()
const { t } = useI18n()

const laneId = ref(props.defaultLaneId ?? props.lanes[0]?.id ?? '')
const phase = ref<'idle' | 'recording' | 'saving'>('idle')
const elapsed = ref(0)
const error = ref('')
let chunks: Float32Array[] = []
let source: MediaStreamAudioSourceNode | null = null
let processor: ScriptProcessorNode | null = null
let sink: GainNode | null = null
let stream: MediaStream | null = null
let timer: ReturnType<typeof setInterval> | null = null
let startedAtSec = 0
let sampleRate = 0

const label = computed(() => (phase.value === 'recording' ? t('editor.recording') : phase.value === 'saving' ? t('editor.savingTake') : t('editor.recordStart')))

function cleanup(): void {
  if (timer !== null) { clearInterval(timer); timer = null }
  try { processor?.disconnect() } catch {}
  try { source?.disconnect() } catch {}
  try { sink?.disconnect() } catch {}
  stream?.getTracks().forEach((track) => track.stop())
  source = null
  processor = null
  sink = null
  stream = null
}

async function start(): Promise<void> {
  if (phase.value !== 'idle') return
  error.value = ''
  if (laneId.value === '' || !props.lanes.some((lane) => lane.id === laneId.value)) {
    error.value = t('editor.recordNoLane')
    return
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const ctx = getSharedAudioCtx()
    if (ctx.state === 'suspended') await ctx.resume()
    source = ctx.createMediaStreamSource(stream)
    processor = ctx.createScriptProcessor(4096, 1, 1)
    sink = ctx.createGain()
    sink.gain.value = 0
    chunks = []
    sampleRate = ctx.sampleRate
    startedAtSec = props.playhead()
    processor.onaudioprocess = (event) => {
      if (phase.value !== 'recording') return
      chunks.push(new Float32Array(event.inputBuffer.getChannelData(0)))
    }
    source.connect(processor)
    processor.connect(sink)
    sink.connect(ctx.destination)
    phase.value = 'recording'
    elapsed.value = 0
    props.startPlayback?.()
    timer = setInterval(() => { elapsed.value += 0.1 }, 100)
  } catch (e) {
    cleanup()
    error.value = t('editor.recordFailed', { reason: e instanceof Error ? e.message : String(e) })
  }
}

async function stop(): Promise<void> {
  if (phase.value !== 'recording') return
  phase.value = 'saving'
  cleanup()
  try {
    const samples = concatRecordedChunks(chunks)
    const seconds = recordedSeconds(samples, sampleRate)
    if (seconds < 0.05) { error.value = t('editor.recordTooShort'); phase.value = 'idle'; return }
    const bytes = encodeWavBytes([samples], sampleRate)
    const file = new File([bytes], takeFileName(), { type: 'audio/wav' })
    const uploaded = await uploadTrack(file, props.takeName(laneId.value))
    emit('take', { url: uploaded.audio_url, name: props.takeName(laneId.value), startSec: startedAtSec, durationSec: seconds, laneId: laneId.value })
    phase.value = 'idle'
    elapsed.value = 0
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
    phase.value = 'idle'
  }
}

onBeforeUnmount(() => { if (phase.value === 'recording') { cleanup() } })
</script>

<template>
  <aside
    class="fixed bottom-4 left-4 z-40 w-72 overflow-hidden rounded-lg border border-border bg-panel shadow-xl"
    role="dialog" :aria-label="t('editor.record')"
  >
    <div class="flex items-center justify-between border-b border-border px-3 py-2">
      <span class="text-xs font-semibold uppercase tracking-wide text-text-dim">{{ t('editor.record') }}</span>
      <button type="button" class="rounded px-1.5 text-sm text-text-dim hover:text-text" :aria-label="t('common.close')" @click="phase === 'idle' ? emit('close') : stop()">✕</button>
    </div>
    <div class="space-y-2 p-3">
      <label class="flex items-center gap-2 text-xs text-text-dim">
        {{ t('editor.recordLane') }}
        <select v-model="laneId" :disabled="phase !== 'idle'" class="rounded-md border border-border bg-panel-2 px-2 py-1 text-xs text-text">
          <option v-for="lane in lanes" :key="lane.id" :value="lane.id">{{ lane.name }}</option>
        </select>
      </label>
      <p v-if="phase === 'recording'" class="font-mono text-sm text-accent1">{{ elapsed.toFixed(1) }} s</p>
      <p v-if="error" class="text-xs text-status-failed">{{ error }}</p>
      <div class="flex items-center justify-end gap-2">
        <button
          type="button" class="rounded-md border border-border px-2 py-1 text-xs text-text hover:bg-panel-2 disabled:opacity-50"
          :disabled="phase !== 'idle'" @click="emit('close')"
        >{{ t('common.cancel') }}</button>
        <button
          v-if="phase !== 'recording'" type="button" class="accent-gradient rounded-md px-3 py-1 text-xs font-medium text-white disabled:opacity-50"
          :disabled="phase === 'saving'" @click="start"
        >{{ label }}</button>
        <button
          v-else type="button" class="rounded-md border border-status-failed/70 bg-status-failed/15 px-3 py-1 text-xs font-medium text-text"
          @click="stop"
        >{{ t('editor.recordStop') }}</button>
      </div>
      <p class="text-[11px] leading-4 text-text-dim">{{ t('editor.recordHint') }}</p>
    </div>
  </aside>
</template>
