<script setup lang="ts">
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import type { PDFPageProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

const props = defineProps<{ src: string }>()
const scrollArea = ref<HTMLDivElement>()
const pages = shallowReactive<PDFPageProxy[]>([])
const page = ref(1)
const totalPages = ref(0)
const scale = ref(1)
const error = ref('')
const readyPages = ref(0)
const selectionRequested = ref(false)
const textReady = computed(() => totalPages.value > 0 && readyPages.value === totalPages.value)
let loadingTask: ReturnType<typeof getDocument> | undefined
let version = 0

async function load() {
  const sequence = ++version
  void loadingTask?.destroy().catch(() => {})
  pages.splice(0)
  page.value = 1
  totalPages.value = 0
  scale.value = 1
  error.value = ''
  readyPages.value = 0
  selectionRequested.value = false
  if (scrollArea.value) scrollArea.value.scrollTop = 0

  try {
    GlobalWorkerOptions.workerSrc = workerUrl
    loadingTask = getDocument({
      url: props.src,
      isEvalSupported: false,
      cMapUrl: '/pdf/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: '/pdf/standard_fonts/',
      wasmUrl: '/pdf/wasm/',
    })
    const pdf = await loadingTask.promise
    if (sequence !== version) return
    totalPages.value = pdf.numPages
    for (let number = 1; number <= pdf.numPages; number++) {
      const next = await pdf.getPage(number)
      if (sequence !== version) return
      pages.push(next)
    }
  } catch {
    if (sequence === version) {
      error.value = 'This PDF could not be opened. You can download it instead.'
      selectionRequested.value = false
    }
  }
}

function goToPage(number: number) {
  const area = scrollArea.value
  const target = area?.children[number - 1]
  if (!area || !(target instanceof HTMLElement)) return
  page.value = number
  area.scrollTop = target.offsetTop - (area.firstElementChild as HTMLElement).offsetTop
}

function updatePage() {
  const area = scrollArea.value
  if (!area || !area.children.length) return
  if (area.scrollTop > 0 && area.scrollTop >= area.scrollHeight - area.clientHeight - 1) {
    page.value = area.children.length
    return
  }
  const top = area.getBoundingClientRect().top + 12
  const index = Array.from(area.children).findIndex(element => element.getBoundingClientRect().bottom > top)
  if (index !== -1) page.value = index + 1
}

async function zoom(delta: number) {
  const current = page.value
  scale.value += delta
  await nextTick()
  goToPage(current)
}

function selectAll() {
  if (error.value) return
  selectionRequested.value = true
  applySelection()
}

function applySelection() {
  if (!selectionRequested.value || !textReady.value || !scrollArea.value) return
  window.getSelection()?.selectAllChildren(scrollArea.value)
  selectionRequested.value = false
}

defineExpose({ selectAll })
watch(textReady, applySelection, { flush: 'post' })
watch(() => props.src, load)
onMounted(load)
onUnmounted(() => { version++; void loadingTask?.destroy().catch(() => {}) })
</script>

<template>
  <div class="pdf-reader">
    <div class="pdf-controls">
      <button class="button" :disabled="page <= 1" @click="goToPage(page - 1)"><KIcon name="chevron-left" /> Previous page</button>
      <span>{{ totalPages ? page : '—' }} / {{ totalPages || '—' }}</span>
      <button class="button" :disabled="page >= pages.length" @click="goToPage(page + 1)">Next page <KIcon name="chevron-right" /></button>
      <button class="icon-button" aria-label="Zoom out" :disabled="scale <= 0.5 || !pages.length" @click="zoom(-0.25)"><KIcon name="minus" /></button>
      <span>{{ Math.round(scale * 100) }}%</span>
      <button class="icon-button" aria-label="Zoom in" :disabled="scale >= 3 || !pages.length" @click="zoom(0.25)"><KIcon name="plus" /></button>
    </div>
    <p v-if="error || !pages.length || selectionRequested" class="notice" role="status">
      {{ error || (selectionRequested ? 'Preparing text from all pages…' : 'Loading PDF…') }}
    </p>
    <div v-show="pages.length && !error" ref="scrollArea" class="pdf-canvas" tabindex="0" aria-label="PDF pages" @scroll.passive="updatePage">
      <PdfPage v-for="pdfPage in pages" :key="pdfPage.pageNumber" :page="pdfPage" :scale="scale" @text-ready="readyPages++" />
    </div>
  </div>
</template>