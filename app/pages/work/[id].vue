<script setup lang="ts">
import { clock, emptyMarks, mediaUrl, rj, statuses } from '#shared/library'
import type { Marks, MediaEntry, Work, Job } from '#shared/library'

definePageMeta({ key: route => route.path })
const route = useRoute()
const id = String(route.params.id)
const preferences = usePreferences()
const player = usePlayer()
const { data: work, error, refresh } = await useFetch<Work & { productUrl: string }>('/api/works/' + encodeURIComponent(id))
const { data: files, error: filesError, status: fileStatus, refresh: refreshFiles } = useFetch<MediaEntry[]>('/api/works/' + encodeURIComponent(id) + '/files', { lazy: true })
const folder = ref('')
const selected = ref<MediaEntry | null>(null)
const reviewOpen = ref(false)
const confirmDelete = ref(false)
const confirmRefresh = ref(false)
const review = ref<Marks>({ ...emptyMarks })
const note = ref('')
const changing = ref(false)
const panel = ref<{ setJob: (job: Job) => void }>()
const parent = (path: string) => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
const visible = computed(() => files.value?.filter(file => parent(file.path) === folder.value) ?? [])
const crumbs = computed(() => folder.value.split('/').filter(Boolean))
const folderPrefs = computed(() => preferences.folders[id] ?? {})
const statusLabel = computed(() => work.value?.marks.status ?? 'Set progress')
const icons = { folder: 'folder', audio: 'music-2', video: 'film', image: 'image', text: 'file-text', pdf: 'file' }

watch(files, (entries, previous) => {
  if (!entries) return
  const exists = (path: string | undefined) => path === '' || entries.some(file => file.path === path && file.kind === 'folder')
  const choices = previous ? [folder.value, folderPrefs.value.pinned, folderPrefs.value.last] : [folderPrefs.value.pinned, folderPrefs.value.last]
  const saved = choices.find(exists)
  if (saved !== undefined) { folder.value = saved; return }
  let discovered = ''
  while (true) {
    const children = entries.filter(file => parent(file.path) === discovered)
    if (children.length !== 1 || children[0]!.kind !== 'folder') break
    discovered = children[0]!.path
  }
  folder.value = discovered
}, { immediate: true })
function selectFolder(path: string) {
  folder.value = path
  preferences.folders[id] = { ...folderPrefs.value, last: path }
}
function pin() {
  if (folderPrefs.value.pinned === folder.value) preferences.folders[id] = { last: folderPrefs.value.last }
  else preferences.folders[id] = { ...folderPrefs.value, pinned: folder.value }
}
function openFile(file: MediaEntry) {
  if (!work.value) return
  if (file.kind === 'folder') selectFolder(file.path)
  else if (file.kind === 'audio') player.start(work.value, file, visible.value)
  else if (!preferences.viewer && (file.kind === 'image' || file.kind === 'video')) {
    window.open(mediaUrl(work.value.id, file.path), '_blank', 'noopener')
  } else selected.value = file
}
async function save(patch?: Partial<Marks>) {
  if (!work.value || changing.value) return
  changing.value = true
  note.value = ''
  try {
    work.value.marks = await $fetch<Marks>('/api/works/' + work.value.id + '/marks', { method: patch ? 'PATCH' : 'DELETE', body: patch })
    return true
  } catch { note.value = 'Could not save your changes.'; return false }
  finally { changing.value = false }
}
function openReview() {
  if (work.value) review.value = { ...work.value.marks }
  reviewOpen.value = true
}
async function saveReview() {
  const { stars, review: text, status } = review.value
  if (await save({ stars, review: text, status })) reviewOpen.value = false
}
async function removeReview() {
  if (await save()) { confirmDelete.value = false; reviewOpen.value = false }
}
async function refreshWork() {
  if (!work.value) return
  confirmRefresh.value = false
  note.value = ''
  try { panel.value?.setJob(await $fetch<Job>('/api/jobs', { method: 'POST', body: { kind: 'refresh', id: work.value.id } })) }
  catch (error) { note.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage || 'Could not start metadata refresh.' }
}
</script>

<template>
  <section class="page work-page">
    <div v-if="error || !work" class="empty-state"><div class="empty-art"><KIcon name="disc-3" /></div><h3>{{ error ? 'Work unavailable' : 'Loading work…' }}</h3><NuxtLink to="/" class="button">Go to library</NuxtLink></div>
    <template v-else>
      <div class="detail-hero">
        <CoverArt :id="work.id" :cover="work.cover" />
        <div class="detail-main">
          <div class="tag-row"><span class="chip selected">{{ rj(work.id) }}</span><span v-if="!work.adult" class="chip">All ages</span><span v-if="work.subtitles" class="chip"><KIcon name="captions" /> Subtitles</span></div>
          <h1>{{ work.title }}</h1>
          <div class="detail-credits"><NuxtLink :to="{ path: '/', query: { q: work.circle } }"><KIcon name="users-round" />{{ work.circle }}</NuxtLink><NuxtLink v-for="actor in work.actors" :key="actor" :to="{ path: '/', query: { q: actor } }"><KIcon name="mic-2" />{{ actor }}</NuxtLink></div>
          <div class="work-meta">
            <span v-if="work.release"><KIcon name="calendar" /> {{ work.release }}</span>
            <span><KIcon name="clock" /> {{ clock(work.duration) }}</span>
            <span v-if="work.price">¥{{ work.price.toLocaleString() }}</span>
            <UPopover v-if="work.breakdown.length" mode="hover" enable-touch>
              <button type="button" class="rating-trigger" aria-label="Community rating breakdown">
                <template v-if="work.average">★ {{ work.average.toFixed(2) }} ({{ work.ratings }} ratings)</template>
                <template v-else>Community ratings</template>
              </button>
              <template #content>
                <div class="rating-breakdown">
                  <strong>Community rating breakdown</strong>
                  <ul>
                    <li v-for="(count, index) in work.breakdown" :key="index">{{ index + 1 }} ★ · {{ count }}</li>
                  </ul>
                </div>
              </template>
            </UPopover>
            <span v-else-if="work.average">★ {{ work.average.toFixed(2) }} ({{ work.ratings }} ratings)</span>
            <span v-if="work.sales">{{ work.sales.toLocaleString() }} sales</span>
            <span v-if="work.reviews">{{ work.reviews }} reviews</span>
          </div>
          <div class="tag-row"><NuxtLink v-for="tag in work.tags" :key="tag" :to="{ path: '/', query: { q: tag } }" class="chip">{{ tag }}</NuxtLink></div>
          <div class="detail-actions">
            <button class="button" :class="{ primary: work.marks.favourite }" :disabled="changing" @click="save({ favourite: !work.marks.favourite })"><KIcon name="heart" /> {{ work.marks.favourite ? 'Favourited' : 'Favourite' }}</button>
            <UDropdownMenu :items="statuses.map(status => ({ label: status, icon: work?.marks.status === status ? 'i-lucide-check' : undefined, onSelect: () => save({ status: work?.marks.status === status ? null : status }) }))">
              <button class="button" :disabled="changing"><KIcon name="list-checks" /> {{ statusLabel }} <KIcon name="chevron-down" /></button>
            </UDropdownMenu>
            <button class="button" @click="openReview"><KIcon name="pencil" /> Review</button>
            <a class="button" :href="work.productUrl" target="_blank" rel="noopener"><KIcon name="external-link" /> DLsite</a>
            <button class="icon-button" aria-label="Refresh metadata" title="Refresh metadata" @click="confirmRefresh = true"><KIcon name="refresh-cw" /></button>
          </div>
          <div class="stars" aria-label="Your rating">
            <button v-for="star in 5" :key="star" :disabled="changing" :class="{ active: star <= work.marks.stars }" :aria-label="'Rate ' + star + ' stars'" @click="save({ stars: work.marks.stars === star ? 0 : star })"><KIcon name="star" /></button>
          </div>
        </div>
      </div>
      <p v-if="note" class="notice error" role="alert">{{ note }}</p>
      <JobPanel ref="panel" :id="work.id" @finished="refresh()" />

      <section class="panel files-panel">
        <div class="panel-heading"><div><h2>Files</h2><p>{{ visible.length }} items</p></div><button class="button" :class="{ primary: folderPrefs.pinned === folder }" :aria-pressed="folderPrefs.pinned === folder" @click="pin"><KIcon name="pin" /> {{ folderPrefs.pinned === folder ? 'Pinned folder' : 'Pin folder' }}</button></div>
        <nav class="breadcrumbs" aria-label="Current folder">
          <button class="text-button" @click="selectFolder('')"><KIcon name="hard-drive" /> Root</button>
          <template v-for="(name, index) in crumbs" :key="index"><KIcon name="chevron-right" /><button class="text-button" @click="selectFolder(crumbs.slice(0, index + 1).join('/'))">{{ name }}</button></template>
        </nav>
        <p v-if="filesError" class="notice" role="alert">The work folder is unavailable. <button class="text-button" @click="refreshFiles()">Retry</button></p>
        <p v-else-if="fileStatus === 'pending'" class="empty-copy">Loading files…</p>
        <p v-else-if="!visible.length" class="empty-copy">No supported files in this folder.</p>
        <div v-for="file in visible" :key="file.path" class="file-row">
          <button class="file-title" @click="openFile(file)"><KIcon :name="file.kind === 'audio' && player.current?.work.id === work.id && player.current.path === file.path ? player.playing ? 'pause' : 'play' : icons[file.kind]" /><span>{{ file.name }}</span></button>
          <small>{{ file.kind === 'folder' ? file.count + ' items' : file.duration ? clock(file.duration) : '' }}</small>
          <template v-if="file.kind === 'audio'">
            <button class="icon-button" aria-label="Play next" title="Play next" @click="player.add(work, file, visible, true)"><KIcon name="list-start" /></button>
            <button class="icon-button" aria-label="Add to queue" title="Add to queue" @click="player.add(work, file, visible)"><KIcon name="list-plus" /></button>
          </template>
          <a v-if="file.kind !== 'folder'" class="icon-button" :href="mediaUrl(work.id, file.path) + '&download=1'" aria-label="Download file" title="Download"><KIcon name="download" /></a>
        </div>
      </section>

      <MediaViewer v-model="selected" :id="work.id" :files="visible" />
      <UModal v-model:open="reviewOpen" title="Your review">
        <template #body>
          <div class="form-stack">
            <label class="field">Rating <select v-model.number="review.stars" class="input"><option v-for="star in [0, 1, 2, 3, 4, 5]" :key="star" :value="star">{{ star ? star + ' stars' : 'Unrated' }}</option></select></label>
            <label class="field">Listening status <select v-model="review.status" class="input"><option :value="null">No status</option><option v-for="status in statuses" :key="status">{{ status }}</option></select></label>
            <label class="field">Review <textarea v-model="review.review" rows="5" maxlength="20000" class="input" /></label>
            <p v-if="note" class="notice error" role="alert">{{ note }}</p>
          </div>
        </template>
        <template #footer><button class="button" :disabled="changing" @click="confirmDelete = true">Delete</button><button class="button primary" :disabled="changing" @click="saveReview">Save review</button></template>
      </UModal>
      <UModal v-model:open="confirmDelete" title="Delete personal record?" description="This clears your favourite, rating, review, and listening status for this work.">
        <template #footer><button class="button" @click="confirmDelete = false">Cancel</button><button class="button primary" :disabled="changing" @click="removeReview">Delete record</button></template>
      </UModal>
      <UModal v-model:open="confirmRefresh" title="Refresh online metadata?" description="Kiku will look up this work and refresh missing artwork.">
        <template #footer><button class="button" @click="confirmRefresh = false">Cancel</button><button class="button primary" @click="refreshWork">Refresh metadata</button></template>
      </UModal>
    </template>
  </section>
</template>
