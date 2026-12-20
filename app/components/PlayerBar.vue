<script setup lang="ts">
import { clock, mediaUrl, rj } from '#shared/library'

const player = usePlayer()
const audio = ref<HTMLAudioElement>()
const editing = ref(false)
const dragging = ref(-1)
const ios = ref(false)
const modes = ['sequential', 'repeat all', 'repeat one', 'shuffle'] as const
const modeIcons = { sequential: 'arrow-right-to-line', 'repeat all': 'repeat', 'repeat one': 'repeat-1', shuffle: 'shuffle' }
const progress = computed(() => player.duration ? Math.min(100, 100 * player.position / player.duration) + '%' : '0%')
const workLink = computed(() => player.current ? '/work/' + rj(player.current.work.id) : '/')
function drop(index: number) {
  if (editing.value && dragging.value >= 0) player.move(dragging.value, index)
  dragging.value = -1
}
function moveLyrics(event: PointerEvent) {
  const target = event.currentTarget as HTMLElement
  target.setPointerCapture(event.pointerId)
  const rect = target.getBoundingClientRect()
  const origin = { x: event.clientX - (rect.left + rect.width / 2), y: event.clientY - rect.bottom }
  function move(next: PointerEvent) {
    player.preferences.lyricPosition = {
      x: Math.min(95, Math.max(5, (next.clientX - origin.x) * 100 / window.innerWidth)),
      y: Math.min(97, Math.max(12, (next.clientY - origin.y) * 100 / window.innerHeight)),
    }
  }
  function finish() { target.removeEventListener('pointermove', move) }
  target.addEventListener('pointermove', move)
  target.addEventListener('lostpointercapture', finish, { once: true })
}
onMounted(() => {
  if (audio.value) player.mount(audio.value)
  ios.value = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
})
</script>

<template>
  <audio ref="audio" preload="metadata" />
  <div v-if="player.lyric && player.lyricsVisible" class="lyrics-overlay"
    :style="{ left: player.preferences.lyricPosition.x + '%', top: player.preferences.lyricPosition.y + '%', fontSize: player.preferences.lyricSize + 'px', color: player.preferences.lyricColour }"
    @pointerdown="moveLyrics" @wheel.prevent="player.preferences.lyricSize = Math.max(12, Math.min(56, player.preferences.lyricSize + ($event.deltaY < 0 ? 1 : -1)))">
    {{ player.lyric }}
  </div>

  <div class="player-bar">
    <div class="now-playing">
      <button class="player-art" :disabled="!player.current" aria-label="Expand player" @click="player.expanded = true">
        <CoverArt v-if="player.current" :id="player.current.work.id" :cover="player.current.work.cover" small />
        <KIcon v-else name="music-2" />
      </button>
      <div class="track-name">
        <button :disabled="!player.current" @click="player.expanded = true">{{ player.current?.name || 'Nothing playing' }}</button>
        <NuxtLink v-if="player.current" :to="workLink">{{ player.current.work.title }}</NuxtLink>
        <small v-else>Select a track to start listening</small>
      </div>
    </div>
    <div class="player-center">
      <div class="transport">
        <button class="icon-button extra-transport" :disabled="!player.current" :aria-label="'Playback mode: ' + player.mode" :title="player.mode"
          @click="player.mode = modes[(modes.indexOf(player.mode) + 1) % modes.length]!"><KIcon :name="modeIcons[player.mode]" /></button>
        <button class="icon-button" aria-label="Previous track" :disabled="player.index <= 0" @click="player.previous"><KIcon name="skip-back" /></button>
        <button class="play-button" :disabled="!player.current" :aria-label="player.playing ? 'Pause' : 'Play'" @click="player.toggle"><KIcon :name="player.playing ? 'pause' : 'play'" /></button>
        <button class="icon-button" aria-label="Next track" :disabled="player.index >= player.queue.length - 1" @click="player.next"><KIcon name="skip-forward" /></button>
        <button class="icon-button extra-transport" aria-label="Toggle lyrics" :disabled="!player.cues.length" :class="{ active: player.cues.length && player.lyricsVisible }" @click="player.lyricsVisible = !player.lyricsVisible"><KIcon name="captions" /></button>
      </div>
      <div class="timeline" :style="{ '--progress': progress }">
        <span>{{ clock(player.position) }}</span>
        <input aria-label="Playback position" type="range" min="0" :max="player.duration || 1" step="0.1" :value="player.position" :disabled="!player.duration" @input="player.seek(Number(($event.target as HTMLInputElement).value))">
        <span>{{ clock(player.duration) }}</span>
      </div>
    </div>
    <div class="player-end">
      <div v-if="!ios" class="volume">
        <button class="icon-button" aria-label="Mute or restore volume" @click="player.setVolume(player.volume ? 0 : 1)"><KIcon :name="player.volume ? 'volume-2' : 'volume-x'" /></button>
        <input aria-label="Volume" type="range" min="0" max="1" step="0.01" :value="player.volume" @input="player.setVolume(Number(($event.target as HTMLInputElement).value))">
      </div>
      <button class="icon-button" aria-label="Open queue" @click="player.queueOpen = true"><KIcon name="list-music" /></button>
      <button class="icon-button extra-transport" :disabled="!player.current" aria-label="Expand player" @click="player.expanded = true"><KIcon name="maximize-2" /></button>
    </div>
    <div v-if="player.error" class="player-error" role="alert">{{ player.error }} <a v-if="player.current" :href="mediaUrl(player.current.work.id, player.current.path) + '&download=1'">Download</a></div>
  </div>

  <UModal v-model:open="player.expanded" title="Now playing">
    <template #body>
      <div v-if="player.current" class="expanded-player">
        <CoverArt :id="player.current.work.id" :cover="player.current.work.cover" />
        <h2>{{ player.current.name }}</h2>
        <NuxtLink :to="workLink" @click="player.expanded = false">{{ player.current.work.title }}</NuxtLink>
        <div class="timeline" :style="{ '--progress': progress }">
          <span>{{ clock(player.position) }}</span>
          <input aria-label="Playback position" type="range" min="0" :max="player.duration || 1" step="0.1" :value="player.position" :disabled="!player.duration" @input="player.seek(Number(($event.target as HTMLInputElement).value))">
          <span>{{ clock(player.duration) }}</span>
        </div>
        <div class="transport">
          <button class="icon-button" :aria-label="'Rewind ' + player.preferences.rewind + ' seconds'" @click="player.seek(player.position - player.preferences.rewind)"><KIcon name="rotate-ccw" /></button>
          <button class="icon-button" aria-label="Previous track" :disabled="player.index <= 0" @click="player.previous"><KIcon name="skip-back" /></button>
          <button class="play-button" :aria-label="player.playing ? 'Pause' : 'Play'" @click="player.toggle"><KIcon :name="player.playing ? 'pause' : 'play'" /></button>
          <button class="icon-button" aria-label="Next track" :disabled="player.index >= player.queue.length - 1" @click="player.next"><KIcon name="skip-forward" /></button>
          <button class="icon-button" :aria-label="'Forward ' + player.preferences.forward + ' seconds'" @click="player.seek(player.position + player.preferences.forward)"><KIcon name="rotate-cw" /></button>
        </div>
        <div class="player-options">
          <label class="field">Playback mode <select v-model="player.mode" class="input"><option v-for="mode in modes" :key="mode">{{ mode }}</option></select></label>
          <label v-if="player.cues.length" class="field"><span><input v-model="player.lyricsVisible" type="checkbox"> Lyrics</span><input v-model.number="player.preferences.lyricSize" aria-label="Lyric size" type="range" min="12" max="56"></label>
        </div>
      </div>
    </template>
  </UModal>

  <USlideover v-model:open="player.queueOpen" title="Playback queue" :description="player.queue.length + ' tracks'">
    <template #body>
      <div v-if="!player.queue.length" class="empty-copy">The queue is empty. Select an audio file or add tracks from a work.</div>
      <div v-for="(track, index) in player.queue" :key="track.key" class="queue-row" :class="{ current: index === player.index }"
        :draggable="editing" @dragstart="dragging = index; $event.dataTransfer?.setData('text/plain', String(index))" @dragend="dragging = -1" @dragover.prevent @drop.prevent="drop(index)">
        <KIcon :name="editing ? 'grip-vertical' : index === player.index ? 'audio-lines' : 'music-2'" />
        <button class="queue-name" :disabled="editing" @click="player.choose(index)"><strong>{{ track.name }}</strong><small>{{ track.work.title }}</small></button>
        <template v-if="editing">
          <button class="icon-button" aria-label="Move earlier" :disabled="index === 0" @click="player.move(index, index - 1)"><KIcon name="chevron-up" /></button>
          <button class="icon-button" aria-label="Move later" :disabled="index === player.queue.length - 1" @click="player.move(index, index + 1)"><KIcon name="chevron-down" /></button>
          <button class="icon-button" aria-label="Remove track" @click="player.remove(index)"><KIcon name="x" /></button>
        </template>
      </div>
    </template>
    <template #footer>
      <button class="button" :disabled="!player.queue.length" @click="editing = !editing">{{ editing ? 'Done' : 'Edit queue' }}</button>
      <button class="button" :disabled="!player.queue.length" @click="player.clear(); editing = false">Clear queue</button>
    </template>
  </USlideover>
</template>
