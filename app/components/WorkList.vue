<script setup lang="ts">
import { clock, rj, statuses } from '#shared/library'
import type { Work } from '#shared/library'

const props = defineProps<{ personal?: boolean }>()
const route = useRoute()
const preferences = usePreferences()
const view = ref<'favourites' | 'reviews' | 'progress'>('favourites')
const status = ref<typeof statuses[number]>('Plan to Listen')
const minimum = ref(0)
const seed = ref(Math.floor(Math.random() * 2 ** 31))
const page = computed(() => Math.max(1, Number(route.query.page) || 1))
const personalPage = ref(1)
const jump = ref(1)
const personalTerms = ref<string[]>([])
const terms = computed(() => props.personal ? personalTerms.value : [route.query.q].flat().filter((value): value is string => typeof value === 'string'))
const items = ref<Work[]>([])
const total = ref(0)
const actualPage = ref(1)
const loading = ref(false)
const problem = ref('')
const feedback = ref('')
const edits = ref<number[]>([])
const sentinel = ref<HTMLElement>()
let sequence = 0
let observer: IntersectionObserver | undefined
const librarySorts = [
  ['newest', 'Recently added'], ['release', 'Release: newest'], ['release-asc', 'Release: oldest'],
  ['code', 'RJ code: highest'], ['code-asc', 'RJ code: lowest'], ['price', 'Price: highest'], ['price-asc', 'Price: lowest'],
  ['rating', 'Personal rating'], ['average', 'Community rating'], ['sales', 'Most sales'], ['reviews', 'Most reviews'],
  ['age', 'All-ages first'], ['random', 'Random order'],
]
const personalSorts = [
  ['edited', 'Recently edited'], ['edited-asc', 'Oldest edit'], ['rating', 'Highest rating'], ['rating-asc', 'Lowest rating'],
  ['release', 'Release: newest'], ['release-asc', 'Release: oldest'], ['reviews', 'Most reviews'], ['reviews-asc', 'Fewest reviews'],
  ['sales', 'Most sales'], ['sales-asc', 'Fewest sales'], ['age', 'All-ages first'], ['age-desc', 'Adult works first'],
]
const sort = computed({
  get: () => props.personal ? preferences.personalSort : preferences.sort,
  set: value => { if (props.personal) preferences.personalSort = value; else preferences.sort = value },
})
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / preferences.pageSize)))
const pages = computed(() => [...new Set([1, actualPage.value - 1, actualPage.value, actualPage.value + 1, pageCount.value])].filter(value => value > 0 && value <= pageCount.value).sort((a, b) => a - b))
const iconFor = { cards: 'layout-grid', list: 'list', artwork: 'images' }

function changePage(value: number) {
  const next = Math.max(1, Math.min(pageCount.value, Math.trunc(value) || 1))
  return navigateTo({ query: { ...route.query, page: next === 1 ? undefined : String(next) } })
}
async function setTerms(next: string[]) {
  if (props.personal) {
    if (next.join(',').length <= 100) personalTerms.value = next
  } else {
    await navigateTo({ query: { ...route.query, page: undefined, q: next.length ? next : undefined } })
  }
}
function toggleTerm(value: string) {
  void setTerms(terms.value.includes(value) ? terms.value.filter(term => term !== value) : [...terms.value, value])
}

async function load(append = false) {
  const request = ++sequence
  loading.value = true
  problem.value = ''
  try {
    const result = await $fetch<{ items: Work[], total: number, page: number }>('/api/works', {
      query: { q: terms.value, page: props.personal ? personalPage.value : page.value, size: preferences.pageSize, sort: sort.value, seed: seed.value,
        view: props.personal ? view.value : undefined, status: status.value, min: minimum.value },
    })
    if (request !== sequence) return
    items.value = append ? [...items.value, ...result.items.filter(item => !items.value.some(existing => existing.id === item.id))] : result.items
    total.value = result.total
    jump.value = actualPage.value = result.page
  } catch {
    if (request === sequence) problem.value = 'The library could not be loaded.'
  } finally {
    if (request === sequence) loading.value = false
  }
}

watch([terms, sort, view, status, minimum, () => preferences.pageSize, seed], (next, before) => {
  if (!props.personal && before?.length && next[0] === before[0] && page.value > 1) {
    void changePage(1)
    return
  }
  personalPage.value = 1
  void load()
}, { immediate: true })
watch(page, () => { if (!props.personal) void load() })
watch(sentinel, (target, previous) => {
  if (previous) observer?.unobserve(previous)
  if (!target || !props.personal) return
  observer ??= new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting) && !loading.value && personalPage.value < pageCount.value) {
      personalPage.value++
      void load(true)
    }
  }, { rootMargin: '160px' })
  observer.observe(target)
})
onUnmounted(() => observer?.disconnect())

async function edit(work: Work, patch: Partial<Work['marks']>) {
  if (edits.value.includes(work.id)) return
  edits.value.push(work.id)
  feedback.value = ''
  try {
    work.marks = await $fetch<Work['marks']>('/api/works/' + work.id + '/marks', { method: 'PATCH', body: patch })
    if (props.personal) { personalPage.value = 1; await load() }
    else if (sort.value === 'rating') await load()
  } catch { feedback.value = 'The change could not be saved.' }
  finally { edits.value = edits.value.filter(id => id !== work.id) }
}
</script>

<template>
  <section class="page">
    <div v-if="personal" class="tabs" aria-label="Personal lists">
      <button v-for="tab in (['favourites', 'reviews', 'progress'] as const)" :key="tab" :class="{ selected: view === tab }" @click="view = tab">{{ tab }}</button>
    </div>

    <div class="section-heading">
      <div><h2>{{ personal ? view : 'All works' }}</h2><span class="count-chip">{{ total }} {{ total === 1 ? 'work' : 'works' }}</span></div>
      <div class="work-view-controls">
        <div class="sort-control"><KIcon name="arrow-down-up" /><select v-model="sort" aria-label="Sort works"><option v-for="[value, label] in (personal ? personalSorts : librarySorts)" :key="value" :value="value">{{ label }}</option></select></div>
        <button v-if="!personal && sort === 'random'" class="icon-button" aria-label="Reshuffle" @click="seed = Math.floor(Math.random() * 2 ** 31)"><KIcon name="refresh-cw" /></button>
        <div class="layout-toggle" aria-label="Library layout">
          <button v-for="layout in (['cards', 'list', 'artwork'] as const)" :key="layout" :aria-label="layout + ' view'" :aria-pressed="preferences.layout === layout" :class="{ selected: preferences.layout === layout }" @click="preferences.layout = layout"><KIcon :name="iconFor[layout]" /></button>
        </div>
      </div>
    </div>

    <div v-if="personal && view !== 'favourites'" class="work-toolbar">
      <select v-if="view === 'progress'" v-model="status" class="input" aria-label="Listening status"><option v-for="entry in statuses" :key="entry">{{ entry }}</option></select>
      <select v-if="view === 'reviews'" v-model.number="minimum" class="input" aria-label="Minimum rating"><option :value="0">Any rating</option><option v-for="star in 5" :key="star" :value="star">{{ star }}+ stars</option></select>
    </div>

    <div v-if="terms.length" class="filter-chips">
      <button v-for="value in terms" :key="value" class="chip selected" @click="toggleTerm(value)">{{ value }} <KIcon name="x" /></button>
      <button class="text-button" @click="setTerms([])">Clear all</button>
    </div>
    <p v-if="feedback" class="notice error" role="alert">{{ feedback }}</p>

    <div v-if="problem" class="empty-state"><p>{{ problem }}</p><button class="button" @click="load()">Retry</button></div>
    <div v-else-if="loading && !items.length" class="empty-state" role="status"><KIcon name="loader-circle" class="spinner" /> Loading your library…</div>
    <div v-else-if="!items.length" class="empty-state">
      <div class="empty-art"><KIcon :name="personal ? 'heart' : terms.length ? 'search' : 'folder-open'" /></div>
      <h3>{{ personal ? 'Nothing here yet' : terms.length ? 'No matching works' : 'Your library is empty' }}</h3>
      <p>{{ personal ? 'Your saved works will appear here.' : terms.length ? 'Try a different search or clear your filters.' : 'Connect a folder with your local audio works to start listening.' }}</p>
      <NuxtLink v-if="!personal && !terms.length" to="/admin" class="button primary"><KIcon name="plus" /> Add a library folder</NuxtLink>
      <button v-else-if="terms.length" class="button" @click="setTerms([])">Clear filters</button>
    </div>
    <div v-else class="work-grid" :class="'layout-' + preferences.layout" :aria-busy="loading">
      <article v-for="work in items" :key="work.id" class="work-card">
        <div class="work-cover">
          <NuxtLink :to="'/work/' + rj(work.id)" :aria-label="work.title"><CoverArt :id="work.id" :cover="work.cover" :small="preferences.layout === 'artwork'" /></NuxtLink>
          <span class="rj-label">{{ rj(work.id) }}</span>
          <button class="heart-button" :class="{ active: work.marks.favourite }" :disabled="edits.includes(work.id)" :aria-label="work.marks.favourite ? 'Remove favourite' : 'Add favourite'" @click="edit(work, { favourite: !work.marks.favourite })"><KIcon name="heart" /></button>
        </div>
        <div class="work-summary">
          <NuxtLink :to="'/work/' + rj(work.id)" class="work-title">{{ work.title }}</NuxtLink>
          <button class="text-button" @click="personal ? navigateTo({ path: '/', query: { q: work.circle } }) : toggleTerm(work.circle)">{{ work.circle }}</button>
          <div class="tag-row">
            <button v-for="tag in work.tags.slice(0, 5)" :key="tag" class="chip" :class="{ selected: terms.some(term => tag.toLowerCase().includes(term.toLowerCase())) }" @click="toggleTerm(tag)">{{ tag }}</button>
          </div>
          <div v-if="work.actors.length" class="actor-row"><NuxtLink v-for="actor in work.actors.slice(0, 3)" :key="actor" :to="{ path: '/', query: { q: actor } }">{{ actor }}</NuxtLink></div>
          <div class="work-meta">
            <span v-if="work.release">{{ work.release }}</span><span v-if="work.duration"><KIcon name="clock" /> {{ clock(work.duration) }}</span>
            <span v-if="work.average"><KIcon name="star" /> {{ work.average.toFixed(1) }}</span>
            <span v-if="work.sales"><KIcon name="shopping-bag" /> {{ work.sales }}</span>
            <span v-if="work.reviews"><KIcon name="message-square" /> {{ work.reviews }}</span>
            <span v-if="work.marks.stars">★ {{ work.marks.stars }}</span><span v-if="!work.adult">All ages</span><span v-if="work.subtitles"><KIcon name="captions" /> Subtitles</span>
          </div>
          <div v-if="personal && view === 'progress'" class="work-meta"><button class="text-button" :disabled="edits.includes(work.id)" @click="edit(work, { status: null })">Clear progress</button></div>
        </div>
      </article>
    </div>
    <div v-if="personal && items.length && actualPage < pageCount" ref="sentinel" class="pagination">
      <button class="button" :disabled="loading" @click="personalPage++; load(true)">{{ loading ? 'Loading…' : 'Load more' }}</button>
    </div>
    <nav v-else-if="!personal && pageCount > 1" class="pagination" aria-label="Pagination">
      <button class="icon-button" aria-label="Previous page" :disabled="actualPage === 1" @click="changePage(actualPage - 1)"><KIcon name="chevron-left" /></button>
      <template v-for="(number, index) in pages" :key="number">
        <span v-if="index && number - pages[index - 1]! > 1">…</span>
        <button class="button" :class="{ primary: actualPage === number }" :aria-current="actualPage === number ? 'page' : undefined" @click="changePage(number)">{{ number }}</button>
      </template>
      <button class="icon-button" aria-label="Next page" :disabled="actualPage === pageCount" @click="changePage(actualPage + 1)"><KIcon name="chevron-right" /></button>
      <form class="page-jump" @submit.prevent="changePage(jump)"><input v-model.number="jump" class="input" aria-label="Go to page" type="number" min="1" :max="pageCount"><button class="button">Go</button></form>
    </nav>
  </section>
</template>
