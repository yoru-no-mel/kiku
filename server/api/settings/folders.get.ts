import { readdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'

export default defineEventHandler(async event => {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(getRequestHost(event))) {
    throw createError({ statusCode: 403, statusMessage: 'Folder browsing is only available through localhost' })
  }
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { path = homedir() } = getQuery(event)
  if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0')) {
    throw createError({ statusCode: 400, statusMessage: 'Enter an absolute folder path' })
  }

  const folder = resolve(path)
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => {
    throw createError({ statusCode: 422, statusMessage: 'Could not open this folder' })
  })
  const parent = dirname(folder)
  const directories = entries
    .filter(entry => entry.isDirectory())
    .map(entry => ({ name: entry.name, path: join(folder, entry.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  return { path: folder, parent: parent === folder ? null : parent, directories }
})
