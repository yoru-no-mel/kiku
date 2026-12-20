import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { dlsiteLocale } from '#shared/provider'
import { defaultSettings, marksSchema, rj, sorts } from '#shared/library'
import type { LibrarySettings, Work } from '#shared/library'

export const dataDir = resolve(process.env.KIKU_DATA_DIR || 'data')
export const databasePath = resolve(dataDir, 'library.sqlite')
type Database = InstanceType<typeof DatabaseSync>
let connection: Database | undefined

export function db() {
  if (connection) return connection
  mkdirSync(dataDir, { recursive: true })
  const next = new DatabaseSync(databasePath)
  next.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;')
  connection = next
  return next
}

export async function migrate() {
  for (const [filename, version] of [['001.sql', 1], ['002.sql', 2]] as const) {
    if (Number(db().prepare('PRAGMA user_version').get()?.user_version) >= version) continue
    const migration = await useStorage('assets:kiku').getItemRaw(filename)
    if (!migration) throw new Error('Kiku database migration is missing: ' + filename)
    db().exec('BEGIN IMMEDIATE')
    try {
      if (Number(db().prepare('PRAGMA user_version').get()?.user_version) < version) {
        db().exec(typeof migration === 'string' ? migration : Buffer.from(migration as Uint8Array).toString('utf8'))
        db().exec('PRAGMA user_version=' + version)
      }
      db().exec('COMMIT')
    } catch (error) {
      db().exec('ROLLBACK')
      throw error
    }
  }
}

export function getSettings(): LibrarySettings {
  const value = db().prepare('SELECT value FROM settings WHERE id=1').get()?.value
  return { ...defaultSettings, ...(value ? JSON.parse(String(value)) : {}) }
}

const select = `SELECT w.*, COALESCE(m.favourite, 0) favourite, COALESCE(m.stars, 0) stars,
  COALESCE(m.review, '') review, m.status, COALESCE(m.edited, 0) edited
  FROM works w LEFT JOIN marks m ON m.work=w.id`

function toWork(row: Record<string, unknown>): Work {
  const { root, directory, favourite, stars, review, status, dlsite_site, dlsite_restricted, ...work } = row
  return {
    ...work,
    tags: JSON.parse(String(row.tags)),
    actors: JSON.parse(String(row.actors)),
    breakdown: JSON.parse(String(row.breakdown)),
    cover: Boolean(row.cover),
    adult: Boolean(row.adult),
    subtitles: Boolean(row.subtitles),
    marks: marksSchema.parse({ favourite: Boolean(favourite), stars, review, status }),
  } as Work
}

export function allWorks() {
  return db().prepare(select).all().map(toWork)
}

export function getWork(id: number) {
  const row = db().prepare(select + ' WHERE w.id=?').get(id)
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Work not found' })
  return toWork(row)
}

const sortKeys: Partial<Record<typeof sorts[number], keyof Work>> = {
  newest: 'modified', release: 'release', code: 'id', price: 'price', edited: 'edited',
  average: 'average', sales: 'sales', reviews: 'reviews', age: 'adult',
}
function seeded(id: number, seed: number) {
  let value = Math.imul(id ^ seed, 0x45d9f3b)
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b)
  return (value ^ (value >>> 16)) >>> 0
}

export function queryWorks(query: Record<string, unknown>) {
  const terms = (Array.isArray(query.q) ? query.q : [query.q]).filter((term): term is string => typeof term === 'string')
    .map(term => term.trim().replace(/^(circle|tag|va):/i, '').toLowerCase()).filter(Boolean)
  const view = String(query.view || '')
  const personal = ['favourites', 'reviews', 'progress'].includes(view)
  const code = !personal && terms.map(term => term.match(/\d+/)?.[0]).find(Boolean)
  const min = Number(query.min) || 0
  const results = allWorks().filter(work => {
    if (query.subtitles === '1' && !work.subtitles) return false
    if (view === 'favourites' && !work.marks.favourite) return false
    if (view === 'reviews' && ((!work.marks.stars && !work.marks.review.trim()) || work.marks.stars < min)) return false
    if (view === 'progress' && work.marks.status !== (query.status || 'Plan to Listen')) return false
    if (code) return work.id === Number(code)
    const fields = personal ? work.tags : [work.title, work.circle, ...work.tags, ...work.actors]
    return terms.every(term => fields.some(field => field.toLowerCase().includes(term)))
  })
  const sort = sorts.find(value => value === query.sort) ?? (personal ? 'edited' : 'newest')
  const base = sort.replace(/-(asc|desc)$/, '') as typeof sort
  const key = sortKeys[base] ?? 'modified'
  const direction = sort.endsWith('-asc') || sort === 'age' ? 1 : -1
  const value = (work: Work) => base === 'rating' ? work.marks.stars : work[key]
  const seed = Number(query.seed) || 1
  results.sort((a, b) => {
    if (sort === 'random') return seeded(a.id, seed) - seeded(b.id, seed) || b.id - a.id
    const left = value(a)
    const right = value(b)
    return (left === right ? 0 : left < right ? -direction : direction) || b.release.localeCompare(a.release) || b.id - a.id
  })
  const size = Math.min(100, Math.max(1, Math.trunc(Number(query.size) || 12)))
  const page = Math.min(Math.max(1, Math.ceil(results.length / size)), Math.max(1, Math.trunc(Number(query.page) || 1)))
  return { total: results.length, page, items: results.slice((page - 1) * size, page * size) }
}

export function idFrom(value: string | undefined) {
  if (!value || !/^(?:RJ)?\d+$/i.test(value)) throw createError({ statusCode: 400, statusMessage: 'Invalid RJ code' })
  const id = Number(value.replace(/^RJ/i, ''))
  if (!Number.isSafeInteger(id) || id < 1) throw createError({ statusCode: 400, statusMessage: 'Invalid RJ code' })
  return id
}

export function productUrl(id: number, locale = 'en', adult = false) {
  const stored = db().prepare('SELECT dlsite_site FROM works WHERE id=?').get(id)?.dlsite_site
  const site = typeof stored === 'string' && /^[a-z]+$/.test(stored) ? stored : adult ? 'maniax' : 'home'
  return `https://www.dlsite.com/${site}/work/=/product_id/${rj(id)}.html/?locale=${dlsiteLocale(locale)}`
}
