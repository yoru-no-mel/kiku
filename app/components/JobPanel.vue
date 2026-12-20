<script setup lang="ts">
import type { Job } from '#shared/library'
const props = defineProps<{ id?: number }>()
const emit = defineEmits<{ finished: [job: Job], status: [job: Job] }>()
const job = ref<Job>()
const problem = ref('')
let connection: EventSource | undefined
onMounted(() => {
  connection = new EventSource('/api/jobs/events')
  connection.onmessage = event => {
    const next: Job = JSON.parse(event.data)
    if (job.value?.state === 'running' && next.state !== 'running' && (!props.id || props.id === next.id)) emit('finished', next)
    job.value = next
    emit('status', next)
    problem.value = ''
  }
  connection.onerror = () => { problem.value = 'Connecting to maintenance status…' }
})
onUnmounted(() => connection?.close())

function setJob(next: Job) { job.value = next }
defineExpose({ setJob })
async function stop() {
  try { await $fetch('/api/jobs/stop', { method: 'POST' }) }
  catch { problem.value = 'Could not stop maintenance.' }
}
</script>

<template>
  <p v-if="problem" class="notice" role="status">{{ problem }}</p>
  <div v-if="job && job.state !== 'idle' && (!id || job.id === id)" class="panel job-panel">
    <div class="panel-heading"><div><h3>Maintenance activity</h3><p>{{ job.kind === 'scan' ? 'Local scan' : job.kind === 'files' ? 'File inspection' : 'Metadata refresh' }} · {{ job.state }}</p></div><button v-if="job.state === 'running'" class="button" @click="stop"><KIcon name="square" /> Stop</button></div>
    <div class="job-counts"><span v-for="(count, name) in job.counts" :key="name">{{ count }} {{ name }}</span></div>
    <pre v-if="job.logs.length" class="job-log" tabindex="0">{{ job.logs.join('\n') }}</pre>
  </div>
</template>
