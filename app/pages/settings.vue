<script setup lang="ts">
const preferences = usePreferences()
const colourMode = useColorMode()
</script>

<template>
  <section class="page narrow-page">
    <div class="page-heading"><span class="eyebrow">SYSTEM</span><h1>Settings<span>.</span></h1></div>
    <div class="panel form-stack">
      <div class="panel-heading"><h2><KIcon name="layout-template" /> Appearance and library</h2></div>
      <div class="settings-grid">
        <label class="field">Appearance<select v-model="colourMode.preference" class="input"><option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option></select></label>
        <label class="field">Works per page<select v-model.number="preferences.pageSize" class="input"><option v-for="size in [12, 24, 36, 48, 72, 96]" :key="size" :value="size">{{ size }}</option></select></label>
        <label class="checkbox-row"><input v-model="preferences.viewer" type="checkbox"> Open images and video in the media viewer</label>
      </div>
    </div>
    <div class="panel form-stack">
      <div class="panel-heading"><h2><KIcon name="headphones" /> Playback</h2></div>
      <div class="settings-grid">
        <label class="field">Rewind<select v-model.number="preferences.rewind" class="input"><option v-for="seconds in [5, 10, 30]" :key="seconds" :value="seconds">{{ seconds }} seconds</option></select></label>
        <label class="field">Skip forward<select v-model.number="preferences.forward" class="input"><option v-for="seconds in [5, 10, 30]" :key="seconds" :value="seconds">{{ seconds }} seconds</option></select></label>
        <label class="field">Subtitle colour<input v-model="preferences.lyricColour" class="input colour-input" type="color"></label>
        <label class="field">Subtitle size · {{ preferences.lyricSize }} px<input v-model.number="preferences.lyricSize" type="range" min="12" max="56"></label>
      </div>
    </div>
  </section>
</template>
