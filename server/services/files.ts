import { readdir, realpath, stat } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { db, getSettings } from '../database/catalogue'
import { fileKind } from '#shared/library'
import type { MediaEntry } from '#shared/library'

function unavailable() {
  return createError({ statusCode: 404, statusMessage: 'Library folder or file is unavailable' })
}

function inside(root: string, path: string) {
  return path.startsWith(root.endsWith(sep) ? root : root + sep)
}

export async function workFolder(id: number) {
  const work = db().prepare('SELECT root,directory FROM works WHERE id=?').get(id)
  const root = getSettings().roots.find(root => root.name === work?.root)
  if (!root || !work) throw unavailable()
  const base = await realpath(root.path).catch(() => { throw unavailable() })
  const planned = resolve(base, String(work.directory))
  const folder = await realpath(planned).catch(() => { throw unavailable() })
  if (!inside(base, folder) || planned !== folder) throw unavailable()
  return folder
}

export async function mediaFile(id: number, relative: string) {
  const parts = relative.split('/')
  if (!relative || parts.some(part => !part || part === '.' || part === '..' || part.includes('\\') || part.includes('\0')) || !fileKind(relative)) throw unavailable()
  const root = await workFolder(id)
  const expected = resolve(root, ...parts)
  const file = await realpath(expected).catch(() => { throw unavailable() })
  if (file !== expected || !inside(root, file)) throw unavailable()
  const info = await stat(file).catch(() => { throw unavailable() })
  if (!info.isFile()) throw unavailable()
  return { file, info }
}

export async function listFiles(id: number) {
  const root = await workFolder(id)
  const known = new Map(db().prepare('SELECT path,duration FROM media_info WHERE work=?').all(id).map(row => [row.path, row.duration]))
  const output: MediaEntry[] = []
  async function walk(folder: string, parent = '') {
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => { throw unavailable() })
    entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name, undefined, { numeric: true }))
    let count = 0
    for (const entry of entries) {
      if (entry.name.includes('\\')) continue
      const path = parent ? parent + '/' + entry.name : entry.name
      if (entry.isDirectory()) {
        const item: MediaEntry = { name: entry.name, path, kind: 'folder' }
        output.push(item)
        count++
        item.count = await walk(resolve(folder, entry.name), path)
      } else if (entry.isFile()) {
        const kind = fileKind(entry.name)
        if (kind) {
          output.push({ name: entry.name, path, kind, duration: Number(known.get(path)) || undefined })
          count++
        }
      }
    }
    return count
  }
  await walk(root)
  return output
}
