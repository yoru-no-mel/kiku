<script setup lang="ts">
import { rj } from '#shared/library'

const route = useRoute()
const player = usePlayer()
const mobileSidebarOpen = ref(false)
const globalSearch = ref('')
const searchInput = ref<HTMLInputElement>()
const alert = ref('')
let notification: ReturnType<typeof setTimeout>
const collection = [
  { label: 'Library', to: '/', icon: 'library-big' },
  { label: 'My Favourites', to: '/favourites', icon: 'heart' },
]
const discovery = [
  { label: 'Tags', to: '/browse/tags', icon: 'tags' },
  { label: 'Circles', to: '/browse/circles', icon: 'users-round' },
  { label: 'Voice Actors', to: '/browse/actors', icon: 'mic-2' },
]
const profileMenu = [
  { label: 'Settings', to: '/settings', icon: 'i-lucide-settings-2' },
  { label: 'Administration', to: '/admin', icon: 'i-lucide-hard-drive' },
]
function notify(text: string) {
  alert.value = text
  clearTimeout(notification)
  notification = setTimeout(() => { alert.value = '' }, 4000)
}
async function randomWork() {
  try {
    const recent: number[] = JSON.parse(sessionStorage.getItem('kiku-random') || '[]')
    const { id } = await $fetch<{ id: number }>('/api/works/random', { query: { exclude: recent.join(',') } })
    sessionStorage.setItem('kiku-random', JSON.stringify([id, ...recent].slice(0, 3)))
    await navigateTo('/work/' + rj(id))
  } catch { notify('No other works are available for a random pick.') }
}
async function search() {
  const term = globalSearch.value.trim()
  if (!term) return
  const current = route.path === '/' ? [route.query.q].flat().filter((value): value is string => typeof value === 'string') : []
  globalSearch.value = ''
  await navigateTo({ path: '/', query: { q: [...new Set([...current, term])] } })
}
function keys(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    searchInput.value?.focus()
    return
  }
  if ((event.target as HTMLElement)?.closest('input, select, textarea, button, [contenteditable="true"]') || !player.current) return
  const actions: Record<string, () => void> = {
    ArrowLeft: () => player.seek(player.position - player.preferences.rewind),
    ArrowRight: () => player.seek(player.position + player.preferences.forward),
    ArrowUp: () => player.setVolume(player.volume + 0.01),
    ArrowDown: () => player.setVolume(player.volume - 0.01),
  }
  if (actions[event.key]) { event.preventDefault(); actions[event.key]!() }
}
watch(() => route.fullPath, () => { mobileSidebarOpen.value = false })
onMounted(() => window.addEventListener('keydown', keys))
onUnmounted(() => { window.removeEventListener('keydown', keys); clearTimeout(notification) })
</script>

<template>
  <UApp>
    <div class="app-shell">
      <button v-if="mobileSidebarOpen" class="mobile-overlay" aria-label="Close navigation" @click="mobileSidebarOpen = false" />
      <aside id="sidebar" class="sidebar" :class="{ 'mobile-visible': mobileSidebarOpen }">
        <NuxtLink to="/" class="brand" aria-label="Kiku home">
          <img src="/kiku.svg" alt="" width="40" height="40">
          <span>kiku</span>
        </NuxtLink>

        <nav class="sidebar-nav" aria-label="Main navigation">
          <div v-for="group in [{ title: 'Collection', links: collection }, { title: 'Discover', links: discovery }]" :key="group.title" class="nav-group">
            <p v-if="group.title === 'Collection'" class="eyebrow">{{ group.title }}</p>
            <NuxtLink v-for="link in group.links" :key="link.to" :to="link.to" class="nav-link" exact-active-class="selected" :aria-label="link.label" :title="link.label">
              <KIcon :name="link.icon" /><span class="nav-label">{{ link.label }}</span>
            </NuxtLink>
            <button v-if="group.title === 'Discover'" class="nav-link" aria-label="Random Work" title="Random Work" @click="randomWork"><KIcon name="shuffle" /><span class="nav-label">Random Work</span></button>
          </div>
        </nav>

        <div class="local-profile">
          <UDropdownMenu :items="profileMenu" :content="{ side: 'top', align: 'start', sideOffset: 8 }">
            <button type="button" class="profile-icon" aria-label="Local profile"><KIcon name="headphones" /></button>
          </UDropdownMenu>
        </div>
      </aside>

      <div class="app-body">
        <header class="topbar">
          <div class="header-location">
            <button class="icon-button menu-toggle" aria-label="Open navigation" :aria-expanded="mobileSidebarOpen" aria-controls="sidebar" @click="mobileSidebarOpen = true"><KIcon name="menu" /></button>
            <NuxtLink to="/" class="mobile-brand" aria-label="Kiku home"><img src="/kiku.svg" alt="" width="30" height="30"></NuxtLink>
            <button v-if="route.path !== '/'" class="icon-button back-button" aria-label="Go back" @click="$router.options.history.state.back ? $router.back() : navigateTo('/')"><KIcon name="arrow-left" /></button>
          </div>
          <form class="global-search" role="search" @submit.prevent="search">
            <KIcon name="search" />
            <input ref="searchInput" v-model="globalSearch" aria-label="Search your library" placeholder="Search your library…">
            <kbd>⌘ K</kbd>
          </form>
        </header>
        <main class="content"><NuxtPage /></main>
      </div>
      <PlayerBar />
      <div v-if="alert" class="toast" role="status">{{ alert }}</div>
    </div>
  </UApp>
</template>
