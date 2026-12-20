<script setup lang="ts">
import { defaultSettings } from '#shared/library'
import type { Job, LibrarySettings } from '#shared/library'

const { data, error } = await useFetch<LibrarySettings>('/api/settings')
const settings = ref<LibrarySettings>(data.value ? structuredClone(toRaw(data.value)) : { ...defaultSettings, roots: [] })
const panel = ref<{ setJob: (job: Job) => void }>()
const busy = ref(false)
const saving = ref(false)
const initial = ref(JSON.stringify(settings.value))
const changed = computed(() => JSON.stringify(settings.value) !== initial.value)
const note = ref('')
const failed = ref(false)
const folderPickerOpen = ref(false)
const folderIndex = ref(0)
const folderPath = ref('')
const folderListing = ref<{ path: string; parent: string | null; directories: { name: string; path: string }[] }>()
const folderError = ref('')
const folderLoading = ref(false)
let folderRequest: AbortController | undefined
const languages = [['en', 'English'], ['ja', 'Japanese'], ['zh-cn', 'Simplified Chinese'], ['zh-tw', 'Traditional Chinese'], ['ko', 'Korean'], ['fr', 'French'], ['de', 'German'], ['es', 'Spanish'], ['it', 'Italian'], ['pt-br', 'Brazilian Portuguese'], ['vi', 'Vietnamese'], ['th', 'Thai'], ['id', 'Indonesian'], ['ar', 'Arabic'], ['sv', 'Swedish']] as const
function message(error: unknown) {
  return (error as { data?: { statusMessage?: string } }).data?.statusMessage || 'The request could not be completed.'
}
async function browseFolders(path?: string) {
  folderRequest?.abort()
  const request = new AbortController()
  folderRequest = request
  folderLoading.value = true
  folderError.value = ''
  folderListing.value = undefined
  if (path !== undefined) folderPath.value = path
  try {
    const listing = await $fetch('/api/settings/folders', { query: { path }, signal: request.signal })
    if (request.signal.aborted) return
    folderListing.value = listing
    folderPath.value = listing.path
  } catch (error) {
    if (!request.signal.aborted) folderError.value = message(error)
  } finally {
    if (!request.signal.aborted) folderLoading.value = false
  }
}
function openFolderPicker(index: number) {
  folderIndex.value = index
  folderPath.value = settings.value.roots[index]?.path || ''
  folderPickerOpen.value = true
  void browseFolders(folderPath.value || undefined)
}
function useFolder() {
  const root = settings.value.roots[folderIndex.value]
  if (!root || busy.value || !folderPath.value.trim()) return
  root.path = folderPath.value.trim()
  folderPickerOpen.value = false
}
watch(folderPickerOpen, open => { if (!open) folderRequest?.abort() })
onUnmounted(() => folderRequest?.abort())
async function save() {
  if (saving.value || busy.value) return false
  saving.value = true
  failed.value = false
  try {
    settings.value = await $fetch<LibrarySettings>('/api/settings', { method: 'PUT', body: settings.value })
    initial.value = JSON.stringify(settings.value)
    note.value = 'Library settings saved.'
    return true
  } catch (error) {
    failed.value = true
    note.value = message(error)
    return false
  } finally { saving.value = false }
}
async function start(kind: NonNullable<Job['kind']>) {
  if (busy.value || saving.value || changed.value) return
  failed.value = false
  note.value = ''
  busy.value = true
  try {
    const next = await $fetch<Job>('/api/jobs', { method: 'POST', body: { kind } })
    panel.value?.setJob(next)
    busy.value = next.state === 'running'
  } catch (error) {
    failed.value = true
    note.value = message(error)
    busy.value = false
  }
}
</script>

<template>
  <section class="page narrow-page">
    <div class="page-heading"><span class="eyebrow">SYSTEM</span><h1>Administration<span>.</span></h1></div>
    <p v-if="error" class="notice error" role="alert">Kiku could not load the saved settings. Reload the page to retry.</p>
    <template v-else>
      <form class="panel form-stack" @submit.prevent="save">
        <div class="panel-heading"><h2><KIcon name="folders" /> Library folders</h2><button type="button" class="button" :disabled="busy" @click="settings.roots.push({ name: '', path: '' })"><KIcon name="plus" /> Add folder</button></div>
        <div v-if="!settings.roots.length" class="empty-copy">No folders connected. Add a folder that contains works named with uppercase RJ codes, such as <code>Title [RJ123456]</code>.</div>
        <div v-for="(root, index) in settings.roots" :key="index" class="root-row">
          <label class="field">Name<input v-model="root.name" class="input" placeholder="Audio collection" required :disabled="busy"></label>
          <div class="field">
            <span>Folder path</span>
            <button type="button" class="input folder-path-button" :aria-label="root.path ? 'Browse folder: ' + root.path : 'Browse for a folder'" :disabled="busy || saving" @click="openFolderPicker(index)">
              <KIcon name="folder-open" /><span>{{ root.path || 'Browse for a folder…' }}</span>
            </button>
          </div>
          <button type="button" class="icon-button" aria-label="Remove folder" :disabled="busy" @click="settings.roots.splice(index, 1)"><KIcon name="trash-2" /></button>
        </div>
        <details class="scan-settings">
          <summary>Scan and provider settings</summary>
          <div class="settings-grid">
            <label class="field">Discovery depth<input v-model.number="settings.depth" class="input" type="number" min="1" max="12" required :disabled="busy"></label>
            <label class="field">Parallel works<input v-model.number="settings.parallel" class="input" type="number" min="1" max="64" required :disabled="busy"></label>
            <label class="field">Metadata language<select v-model="settings.language" class="input" :disabled="busy"><option v-for="[value, name] in languages" :key="value" :value="value">{{ name }}</option></select></label>
            <label class="field">Request timeout (seconds)<input v-model.number="settings.timeout" class="input" type="number" min="1" max="120" required :disabled="busy"></label>
            <label class="field">Retries<input v-model.number="settings.retries" class="input" type="number" min="0" max="10" required :disabled="busy"></label>
            <label class="field">Retry delay (seconds)<input v-model.number="settings.delay" class="input" type="number" min="0" max="60" required :disabled="busy"></label>
            <label class="field">DLsite cookie file (optional)<input v-model="settings.dlsiteCookies" class="input" placeholder="Default: cookie.txt in project root" :disabled="busy"></label>
            <label class="checkbox-row"><input v-model="settings.skipCleanup" type="checkbox" :disabled="busy"> Keep missing entries during scans</label>
            <label class="checkbox-row"><input v-model="settings.online" type="checkbox" :disabled="busy"> Fetch metadata during scans</label>
          </div>
        </details>
        <div class="panel-actions"><button class="button primary" :disabled="busy || saving || !changed"><KIcon name="save" /> Save settings</button></div>
      </form>
      <div class="panel form-stack">
        <div class="panel-heading"><h2><KIcon name="scan-search" /> Maintenance</h2></div>
        <p v-if="changed" class="muted">Save your settings before starting maintenance.</p>
        <p v-if="!settings.skipCleanup" class="muted">A local scan removes catalogue entries and personal marks for missing work folders.</p>
        <div class="panel-actions">
          <button class="button primary" :disabled="busy || saving || changed || !settings.roots.length" @click="start('scan')"><KIcon name="scan" /> Scan local files</button>
          <button class="button" :disabled="busy || saving || changed" @click="start('files')"><KIcon name="files" /> Scan local file changes</button>
          <button class="button" :disabled="busy || saving || changed" @click="start('refresh')"><KIcon name="refresh-cw" /> Update audio information</button>
        </div>
        <p v-if="note" class="notice" :class="{ error: failed }" role="status">{{ note }}</p>
      </div>
      <JobPanel ref="panel" @status="busy = $event.state === 'running'" />
    </template>
    <UModal v-model:open="folderPickerOpen" title="Choose a library folder" description="Browse folders on the computer running Kiku, or enter an absolute path.">
      <template #body>
        <div class="form-stack">
          <form class="folder-path-form" @submit.prevent="browseFolders(folderPath.trim())">
            <label class="field">Folder path<input v-model="folderPath" class="input" placeholder="/path/to/audio" :disabled="folderLoading" required></label>
            <button type="submit" class="button" :disabled="folderLoading">Go</button>
          </form>
          <div class="panel-actions">
            <button type="button" class="button" :disabled="folderLoading" @click="browseFolders()">Home</button>
            <button type="button" class="button" :disabled="!folderListing?.parent" @click="browseFolders(folderListing?.parent ?? undefined)"><KIcon name="arrow-up" /> Up</button>
          </div>
          <p v-if="folderLoading" class="muted" role="status">Loading folders…</p>
          <p v-else-if="folderError" class="notice error" role="alert">{{ folderError }}</p>
          <ul v-else-if="folderListing?.directories.length" class="folder-list" aria-label="Folders">
            <li v-for="folder in folderListing.directories" :key="folder.path">
              <button type="button" class="nav-link" @click="browseFolders(folder.path)"><KIcon name="folder" /> {{ folder.name }}</button>
            </li>
          </ul>
          <p v-else class="muted">No subfolders.</p>
        </div>
      </template>
      <template #footer>
        <button type="button" class="button" @click="folderPickerOpen = false">Cancel</button>
        <button type="button" class="button primary" :disabled="busy || folderLoading || !folderPath.trim()" @click="useFolder">Use path</button>
      </template>
    </UModal>
  </section>
</template>
