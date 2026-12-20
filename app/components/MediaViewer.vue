<script setup lang="ts">
import { mediaUrl } from '#shared/library'
import type { MediaEntry } from '#shared/library'

const props = defineProps<{ id: number, files: MediaEntry[] }>()
const selected = defineModel<MediaEntry | null>({ required: true })
const player = usePlayer()
const thumbnails = ref(true)
const content = ref<HTMLDivElement>()
const pdfReader = ref<{ selectAll: () => void }>()
const strip = ref<HTMLDivElement>()
const text = ref('')
const error = ref('')
const loading = ref(false)
const PdfReader = defineAsyncComponent(() => import('./PdfReader.vue'))
const imageFamily = computed(() => selected.value?.kind === 'image' || selected.value?.kind === 'video')
const group = computed(() => props.files.filter(file => imageFamily.value ? ['image', 'video'].includes(file.kind) : file.kind === selected.value?.kind))
const position = computed(() => group.value.findIndex(file => file.path === selected.value?.path))
const src = computed(() => selected.value ? mediaUrl(props.id, selected.value.path) : '')
const open = computed({ get: () => selected.value !== null, set: value => { if (!value) selected.value = null } })
let sequence = 0

watch(src, async value => {
  const request = ++sequence
  text.value = ''
  error.value = ''
  loading.value = false
  if (selected.value?.kind !== 'text') return
  loading.value = true
  try {
    const contents = await $fetch<string>(value, { responseType: 'text' })
    if (request === sequence) text.value = contents
  } catch {
    if (request === sequence) error.value = 'This text file could not be opened.'
  } finally {
    if (request === sequence) loading.value = false
  }
})
watch(position, async () => {
  await nextTick()
  const row = strip.value
  const active = row?.querySelector<HTMLElement>('[aria-current="true"]')
  if (!row || !active) return
  row.scrollLeft = Math.max(0, active.offsetLeft - (row.clientWidth - active.clientWidth) / 2)
})
function shift(delta: number) {
  const file = group.value[position.value + delta]
  if (file) selected.value = file
}
function keyboard(event: KeyboardEvent) {
  if (!open.value) return
  if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'a'
    && (selected.value?.kind === 'text' || selected.value?.kind === 'pdf')) {
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, [contenteditable]:not([contenteditable="false"])')) return
    event.preventDefault()
    const selection = window.getSelection()
    selection?.removeAllRanges()
    if (selected.value?.kind === 'pdf') pdfReader.value?.selectAll()
    else {
      const text = content.value?.querySelector('.text-reader')
      if (text) selection?.selectAllChildren(text)
    }
    return
  }
  if (event.key === 'PageDown' || event.key === 'PageUp') {
    if (!imageFamily.value) return
    event.preventDefault()
    shift(event.key === 'PageDown' ? -1 : 1)
  }
}
onMounted(() => window.addEventListener('keydown', keyboard))
onUnmounted(() => window.removeEventListener('keydown', keyboard))
let lastWheel = 0
function wheel(event: WheelEvent) {
  if (!imageFamily.value || Math.abs(event.deltaY) < 20 || Date.now() - lastWheel < 280) return
  lastWheel = Date.now()
  shift(event.deltaY < 0 ? -1 : 1)
}
async function fullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await content.value?.requestFullscreen?.()
}
</script>

<template>
  <UModal v-model:open="open" :title="selected?.name || 'Media viewer'" :ui="{ content: 'max-w-5xl w-[calc(100%_-_2rem)]' }">
    <template #body>
      <div ref="content" class="viewer">
        <div class="viewer-controls">
          <button class="button" :disabled="position <= 0" @click="shift(-1)"><KIcon name="chevron-left" /> Previous file</button>
          <span>{{ position + 1 }} / {{ group.length }}</span>
          <button class="button" :disabled="position >= group.length - 1" @click="shift(1)">Next file <KIcon name="chevron-right" /></button>
          <button v-if="imageFamily" class="icon-button" :aria-pressed="thumbnails" aria-label="Toggle thumbnails" @click="thumbnails = !thumbnails"><KIcon name="images" /></button>
          <button v-if="imageFamily" class="icon-button" aria-label="Toggle fullscreen" @click="fullscreen"><KIcon name="maximize" /></button>
          <a :href="src" target="_blank" rel="noopener" class="icon-button" aria-label="Open in a new tab"><KIcon name="external-link" /></a>
          <a :href="src + '&download=1'" class="icon-button" aria-label="Download"><KIcon name="download" /></a>
        </div>
        <p v-if="error || loading" class="notice" role="status">{{ error || 'Opening file…' }}</p>
        <div v-if="imageFamily" class="gallery-media" @wheel="wheel">
          <img v-if="selected?.kind === 'image'" :key="src" :src="src" :alt="selected.name" @error="error = 'This image could not be opened.'">
          <video v-else :key="src" :src="src" controls playsinline @play="player.pause" @error="error = 'This video could not be played. You can download it instead.'" />
        </div>
        <pre v-else-if="selected?.kind === 'text' && !loading && !error" class="text-reader">{{ text }}</pre>
        <PdfReader v-else-if="selected?.kind === 'pdf'" :key="src" ref="pdfReader" :src="src" />
        <div v-if="imageFamily && thumbnails" ref="strip" class="gallery-thumbnails">
          <button v-for="file in group" :key="file.path" :title="file.name" :aria-label="file.name" :aria-current="file.path === selected?.path ? 'true' : undefined" @click="selected = file">
            <img v-if="file.kind === 'image'" :src="mediaUrl(id, file.path)" alt="" loading="lazy"><KIcon v-else name="film" />
          </button>
        </div>
      </div>
    </template>
  </UModal>
</template>
