<script setup lang="ts">
import { TextLayer } from 'pdfjs-dist'
import type { PDFPageProxy } from 'pdfjs-dist'

const props = defineProps<{ page: PDFPageProxy, scale: number }>()
const emit = defineEmits<{ textReady: [] }>()
const container = ref<HTMLDivElement>()
const canvas = ref<HTMLCanvasElement>()
const pageText = ref<HTMLDivElement>()
const visible = ref(false)
const error = ref(false)
const viewport = computed(() => props.page.getViewport({ scale: props.scale }))
let textLayer: TextLayer | undefined
let observer: IntersectionObserver | undefined
let mounted = false
let textRendered = false

async function renderText() {
  if (!pageText.value) return
  try {
    const layer = new TextLayer({
      container: pageText.value,
      viewport: viewport.value,
      textContentSource: props.page.streamTextContent(),
    })
    textLayer = layer
    await layer.render()
    if (!mounted) return
    textRendered = true
    layer.update({ viewport: viewport.value })
  } catch {
    // Keep the page image available if this page has no readable text layer.
  } finally {
    if (mounted) emit('textReady')
  }
}

watch(viewport, value => {
  if (textRendered) textLayer?.update({ viewport: value })
})

watch([canvas, viewport], async ([target, view], _, onCleanup) => {
  if (!target) return
  error.value = false
  const ratio = window.devicePixelRatio || 1
  target.width = Math.ceil(view.width * ratio)
  target.height = Math.ceil(view.height * ratio)
  const task = props.page.render({ canvas: target, viewport: view, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] })
  let cancelled = false
  onCleanup(() => { cancelled = true; task.cancel() })
  try {
    await task.promise
  } catch {
    if (!cancelled) error.value = true
  }
}, { flush: 'post' })

onMounted(() => {
  mounted = true
  if (container.value) {
    observer = new IntersectionObserver(([entry]) => { visible.value = !!entry?.isIntersecting })
    observer.observe(container.value)
  }
  void renderText()
})

onUnmounted(() => {
  mounted = false
  observer?.disconnect()
  textLayer?.cancel()
})
</script>

<template>
  <div ref="container" class="pdf-page" :style="{
    width: Math.ceil(viewport.width) + 'px',
    height: Math.ceil(viewport.height) + 'px',
    '--total-scale-factor': String(viewport.scale * viewport.userUnit),
  }">
    <canvas v-if="visible" ref="canvas" :aria-label="'PDF page ' + page.pageNumber" />
    <div class="pdf-page-text"><div ref="pageText" class="pdf-text-layer" /></div>
    <p v-if="error" class="pdf-page-error" role="status">Page {{ page.pageNumber }} could not be rendered.</p>
  </div>
</template>
