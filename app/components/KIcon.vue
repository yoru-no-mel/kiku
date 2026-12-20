<script setup lang="ts">
defineProps<{ name: string }>()
</script>

<template>
  <UIcon :name="'i-lucide-' + name" aria-hidden="true" />
</template>
