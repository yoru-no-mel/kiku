import { z } from 'zod'

export { rj } from './provider'

export const statuses = ['Plan to Listen', 'Listening', 'Completed', 'Replaying', 'Postponed'] as const
export const sorts = ['newest', 'release', 'release-asc', 'code', 'code-asc', 'price', 'price-asc', 'rating', 'average', 'sales', 'reviews', 'age', 'random', 'edited', 'edited-asc', 'rating-asc', 'reviews-asc', 'sales-asc', 'age-desc'] as const
export const marksSchema = z.object({
  favourite: z.boolean(),
  stars: z.number().int().min(0).max(5),
  review: z.string().max(20_000),
  status: z.enum(statuses).nullable(),
})
export type Marks = z.infer<typeof marksSchema>
export const emptyMarks: Marks = { favourite: false, stars: 0, review: '', status: null }
export const settingsSchema = z.object({
  roots: z.array(z.object({ name: z.string().trim().min(1), path: z.string().trim().min(1) })).max(100),
  depth: z.number().int().min(1).max(12),
  parallel: z.number().int().min(1).max(64),
  skipCleanup: z.boolean(),
  online: z.boolean(),
  language: z.enum(['en', 'ja', 'zh-cn', 'zh-tw', 'ko', 'fr', 'de', 'es', 'it', 'pt-br', 'vi', 'th', 'id', 'ar', 'sv']),
  dlsiteCookies: z.string().trim().default(''),
  timeout: z.number().int().min(1).max(120),
  retries: z.number().int().min(0).max(10),
  delay: z.number().int().min(0).max(60),
})
export type LibrarySettings = z.infer<typeof settingsSchema>
export const defaultSettings: LibrarySettings = { roots: [], depth: 2, parallel: 16, skipCleanup: false, online: true, language: 'en', dlsiteCookies: '', timeout: 10, retries: 5, delay: 2 }

const extensions: Record<string, readonly string[]> = {
  audio: ['mp3', 'ogg', 'opus', 'wav', 'aac', 'flac', 'm4a', 'mka'],
  video: ['mp4', 'mkv', 'webm'],
  image: ['jpg', 'jpeg', 'png', 'webp'],
  text: ['txt', 'lrc', 'srt', 'vtt', 'ass'],
  pdf: ['pdf'],
}
export type FileKind = 'audio' | 'video' | 'image' | 'text' | 'pdf' | 'folder'
export function fileKind(name: string): FileKind | undefined {
  const extension = name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''
  return Object.keys(extensions).find(kind => extensions[kind]!.includes(extension)) as FileKind | undefined
}
export interface MediaEntry {
  name: string
  path: string
  kind: FileKind
  duration?: number
  count?: number
}
export interface Work {
  id: number
  title: string
  circle: string
  tags: string[]
  actors: string[]
  modified: number
  release: string
  price: number
  sales: number
  average: number
  ratings: number
  reviews: number
  breakdown: number[]
  adult: boolean
  duration: number
  subtitles: boolean
  cover: boolean
  marks: Marks
  edited: number
}
export type Directory = 'tags' | 'circles' | 'actors'
export interface Job {
  state: 'idle' | 'running' | 'completed' | 'failed' | 'cancelled'
  kind?: 'scan' | 'files' | 'refresh'
  id?: number
  logs: string[]
  counts: { added: number, updated: number, skipped: number, failed: number }
}
export const mediaUrl = (id: number, path: string) => '/api/media/' + id + '?' + new URLSearchParams({ path })
export function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds || 0))
  const minutes = Math.floor(whole / 60)
  const tail = String(whole % 60).padStart(2, '0')
  return minutes >= 60 ? Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') + ':' + tail : minutes + ':' + tail
}
