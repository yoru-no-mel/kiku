<script setup lang="ts">
const props = defineProps<{ id: number, cover?: boolean, small?: boolean }>()
const failed = ref(false)
watch(() => [props.id, props.cover], () => { failed.value = false })
</script>

<template>
  <div class="cover-art">
    <img v-if="cover && !failed" :src="'/api/covers/' + id + (small ? '?size=small' : '')" alt="" loading="lazy" @error="failed = true">
    <KIcon v-else name="audio-lines" />
  </div>
</template>
