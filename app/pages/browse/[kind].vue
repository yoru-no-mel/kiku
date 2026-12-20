<script setup lang="ts">
const route = useRoute()
const labels = { tags: ['Tags', 'tags'], circles: ['Circles', 'users-round'], actors: ['Voice Actors', 'mic-2'] } as const
const kind = computed(() => Object.hasOwn(labels, String(route.params.kind)) ? route.params.kind as keyof typeof labels : 'tags')
const filter = ref('')
const { data, status, error, refresh } = await useFetch<{ name: string, count: number }[]>('/api/labels', { query: { kind } })
const matches = computed(() => data.value?.filter(item => item.name.toLowerCase().includes(filter.value.trim().toLowerCase())) ?? [])
watch(kind, () => { filter.value = '' })
</script>

<template>
  <section class="page">
    <div class="page-heading"><h1>{{ labels[kind][0] }}<span>.</span></h1></div>
    <div class="work-toolbar"><div class="inline-search"><KIcon name="search" /><input v-model="filter" :aria-label="'Filter ' + labels[kind][0]" :placeholder="'Filter ' + labels[kind][0].toLowerCase() + '…'"></div></div>
    <div v-if="matches.length" class="cloud">
      <NuxtLink v-for="{ name, count } in matches" :key="name" :to="{ path: '/', query: { q: name } }" class="chip" :style="{ fontSize: Math.min(25, 13 + Math.log2(count) * 2) + 'px' }">{{ name }} <span>{{ count }}</span></NuxtLink>
    </div>
    <div v-else class="empty-state">
      <div class="empty-art"><KIcon :name="labels[kind][1]" /></div>
      <h3>{{ error ? 'Could not load labels' : status === 'pending' ? 'Loading…' : 'No matches' }}</h3>
      <button v-if="error" class="button" @click="refresh()">Retry</button>
    </div>
  </section>
</template>
