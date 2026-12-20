import { defineStore } from 'pinia'
import { mediaUrl, rj } from '#shared/library'
import type { MediaEntry, Work } from '#shared/library'

export interface Track {
  path: string
  name: string
  work: { id: number, title: string, cover: boolean }
  subtitle?: string
  key: number
}
type Cue = { time: number, text: string }
let nextKey = 0

function timestamp(value: string) {
  return value.replace(',', '.').split(':').map(Number).reduce((seconds, unit) => seconds * 60 + unit, 0)
}

function parseLyrics(text: string, path: string) {
  const cues: Cue[] = []
  if (/\.lrc$/i.test(path)) {
    const offset = Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1] ?? 0) / 1000
    for (const line of text.split(/\r?\n/)) {
      const times = [...line.matchAll(/\[(\d+:\d+(?:[.,]\d+)?)\]/g)]
      const content = line.replace(/\[[^\]]+\]/g, '').trim()
      for (const time of times) cues.push({ time: timestamp(time[1]!) + offset, text: content })
    }
  } else {
    for (const block of text.replace(/\r/g, '').split(/\n[\t ]*\n/)) {
      const lines = block.split('\n')
      const index = lines.findIndex(line => line.includes('-->'))
      const start = (lines[index] ?? '').split('-->')[0]!.trim()
      if (/^(?:\d+:)?\d+:\d+(?:[.,]\d+)?$/.test(start)) cues.push({ time: timestamp(start), text: lines.slice(index + 1).join(' ').replace(/<[^>]*>/g, '').trim() })
    }
  }
  return cues.sort((a, b) => a.time - b.time)
}

export const usePlayer = defineStore('player', () => {
  const queue = ref<Track[]>([])
  const index = ref(0)
  const current = computed(() => queue.value[index.value])
  const audio = shallowRef<HTMLAudioElement>()
  const playing = ref(false)
  const position = ref(0)
  const duration = ref(0)
  const volume = ref(1)
  const mode = ref<'sequential' | 'repeat all' | 'repeat one' | 'shuffle'>('sequential')
  const error = ref('')
  const expanded = ref(false)
  const queueOpen = ref(false)
  const lyricsVisible = ref(true)
  const cues = ref<Cue[]>([])
  const lyric = computed(() => cues.value.findLast(cue => cue.time <= position.value)?.text ?? '')
  const sleep = ref(import.meta.client ? sessionStorage.getItem('kiku-sleep') || '' : '')
  const preferences = usePreferences()

  function trackFor(work: Work, file: MediaEntry, folder: MediaEntry[]): Track {
    const name = file.name.toLowerCase()
    const stem = name.replace(/\.[^.]+$/, '')
    const subtitle = folder.find(entry => {
      const candidate = entry.name.toLowerCase().match(/^(.*)\.(lrc|srt|vtt)$/)?.[1]
      return candidate === name || candidate === stem
    })
    return { path: file.path, name: file.name, work: { id: work.id, title: work.title, cover: work.cover }, subtitle: subtitle?.path, key: ++nextKey }
  }

  function report(errorValue: unknown) {
    if (errorValue instanceof DOMException && errorValue.name === 'AbortError') return
    error.value = 'This track could not be played. You can download the original file.'
  }
  function play() { void audio.value?.play().catch(report) }
  function pause() { audio.value?.pause() }
  function toggle() { if (playing.value) pause(); else play() }

  function load(start: boolean) {
    const element = audio.value
    const track = current.value
    error.value = ''
    cues.value = []
    duration.value = 0
    position.value = 0
    if (element) {
      element.pause()
      if (track) element.src = mediaUrl(track.work.id, track.path)
      else element.removeAttribute('src')
      element.load()
      if (start && track) play()
    }
    if (track?.subtitle) {
      void $fetch<string>(mediaUrl(track.work.id, track.subtitle), { responseType: 'text' }).then(text => {
        if (current.value?.key === track.key) cues.value = parseLyrics(text, track.subtitle!)
      }).catch(() => {})
    }
    if (import.meta.client && 'mediaSession' in navigator) {
      navigator.mediaSession.metadata = track ? new MediaMetadata({
        title: track.name, album: track.work.title, artist: rj(track.work.id),
        artwork: [{ src: track.work.cover ? '/api/covers/' + track.work.id : '/kiku.svg' }],
      }) : null
    }
  }

  function choose(next: number, start = true) {
    if (next < 0 || next >= queue.value.length) return
    index.value = next
    load(start)
  }
  function start(work: Work, file: MediaEntry, folder: MediaEntry[]) {
    if (current.value?.work.id === work.id && current.value.path === file.path) return toggle()
    queue.value = folder.filter(entry => entry.kind === 'audio').map(entry => trackFor(work, entry, folder))
    choose(queue.value.findIndex(track => track.path === file.path))
  }
  function add(work: Work, file: MediaEntry, folder: MediaEntry[], next = false) {
    const hadItems = queue.value.length > 0
    const track = trackFor(work, file, folder)
    if (next && hadItems) queue.value.splice(index.value + 1, 0, track)
    else queue.value.push(track)
    if (!hadItems) choose(0, false)
  }
  function move(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || from >= queue.value.length || to >= queue.value.length) return
    const active = current.value?.key
    queue.value.splice(to, 0, queue.value.splice(from, 1)[0]!)
    index.value = queue.value.findIndex(track => track.key === active)
  }
  function remove(at: number) {
    if (at < 0 || at >= queue.value.length) return
    queue.value.splice(at, 1)
    if (at === index.value) {
      index.value = 0
      load(false)
    } else if (at < index.value) index.value--
  }
  function clear() {
    queue.value = []
    index.value = 0
    load(false)
  }
  function seek(value: number) {
    if (!audio.value || !Number.isFinite(value)) return
    audio.value.currentTime = Math.min(duration.value, Math.max(0, value))
    position.value = audio.value.currentTime
  }
  function setVolume(value: number) {
    volume.value = Math.min(1, Math.max(0, value))
    if (audio.value) audio.value.volume = volume.value
  }
  const previous = () => choose(index.value - 1)
  const next = () => choose(index.value + 1)
  function ended() {
    if (mode.value === 'repeat one') { seek(0); play() }
    else if (mode.value === 'repeat all') choose((index.value + 1) % queue.value.length)
    else if (mode.value === 'shuffle') choose(Math.floor(Math.random() * queue.value.length))
    else next()
  }
  function setSleep(value: string) {
    sleep.value = value
    if (value) sessionStorage.setItem('kiku-sleep', value)
    else sessionStorage.removeItem('kiku-sleep')
  }
  function update() {
    if (!audio.value) return
    position.value = audio.value.currentTime
    duration.value = Number.isFinite(audio.value.duration) ? audio.value.duration : 0
    if ('mediaSession' in navigator && duration.value) {
      navigator.mediaSession.setPositionState?.({ duration: duration.value, position: Math.min(position.value, duration.value), playbackRate: audio.value.playbackRate })
    }
    const now = new Date()
    if (playing.value && sleep.value === [now.getHours(), now.getMinutes()].map(value => String(value).padStart(2, '0')).join(':')) {
      pause()
      setSleep('')
    }
  }
  function mount(element: HTMLAudioElement) {
    audio.value = element
    const setPlaying = (value: boolean) => {
      playing.value = value
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = value ? 'playing' : current.value ? 'paused' : 'none'
    }
    element.addEventListener('playing', () => { error.value = ''; setPlaying(true) })
    element.addEventListener('pause', () => setPlaying(false))
    element.addEventListener('timeupdate', update)
    element.addEventListener('durationchange', update)
    element.addEventListener('ended', () => { setPlaying(false); ended() })
    element.addEventListener('error', () => { if (current.value) report(element.error) })
    if ('mediaSession' in navigator) {
      const actions: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
        play, pause, previoustrack: previous, nexttrack: next,
        seekbackward: event => seek(position.value - (event.seekOffset ?? 10)),
        seekforward: event => seek(position.value + (event.seekOffset ?? 10)),
        seekto: event => { if (event.seekTime !== undefined) seek(event.seekTime) },
      }
      for (const [action, handler] of Object.entries(actions)) {
        try { navigator.mediaSession.setActionHandler(action as MediaSessionAction, handler) } catch { /* Platform-specific action. */ }
      }
    }
  }
  return { queue, index, current, playing, position, duration, volume, mode, error, expanded, queueOpen, lyricsVisible, cues, lyric, sleep, preferences,
    mount, start, add, choose, move, remove, clear, play, pause, toggle, seek, setVolume, previous, next, setSleep }
})
