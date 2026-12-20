import { defineStore } from 'pinia'

export const usePreferences = defineStore('preferences', () => {
  const pageSize = useState('page-size', () => 12)
  const layout = useState<'cards' | 'list' | 'artwork'>('layout', () => 'cards')
  const sort = useState('library-sort', () => 'newest')
  const personalSort = useState('personal-sort', () => 'edited')
  const rewind = useState('rewind', () => 5)
  const forward = useState('forward', () => 30)
  const viewer = useState('viewer', () => true)
  const lyricSize = useState('lyric-size', () => 20)
  const lyricColour = useState('lyric-colour', () => '#c6abff')
  const lyricPosition = useState('lyric-position', () => ({ x: 50, y: 84 }))
  const folders = useState<Record<string, { last?: string, pinned?: string }>>('folders', () => ({}))
  const saved = { pageSize, layout, sort, personalSort, rewind, forward, viewer, lyricSize, lyricColour, lyricPosition, folders }

  if (import.meta.client) {
    try {
      const data = JSON.parse(localStorage.getItem('kiku-preferences') || '{}')
      for (const [key, value] of Object.entries(saved)) {
        const stored = data[key]
        if (stored != null && typeof stored === typeof value.value) (value as Ref<unknown>).value = stored
      }
    } catch { /* Browser storage is optional. */ }
    watch(Object.values(saved), () => {
      try { localStorage.setItem('kiku-preferences', JSON.stringify(Object.fromEntries(Object.entries(saved).map(([key, value]) => [key, value.value])))) } catch { /* Storage may be unavailable. */ }
    }, { deep: true })
  }
  return saved
})
