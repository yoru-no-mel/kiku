import { isAbsolute, resolve } from 'node:path'
import { db } from '../database/catalogue'
import { jobStatus } from '../services/jobs'
import { settingsSchema } from '#shared/library'
export default defineEventHandler(async event => {
  const settings = await readValidatedBody(event, settingsSchema.parse)
  if (jobStatus().state === 'running') throw createError({ statusCode: 409, statusMessage: 'Stop maintenance before changing settings' })
  if (settings.roots.some(root => !isAbsolute(root.path))) throw createError({ statusCode: 400, statusMessage: 'Library paths must be absolute' })
  if (settings.dlsiteCookies && !isAbsolute(settings.dlsiteCookies)) throw createError({ statusCode: 400, statusMessage: 'The DLsite cookie path must be absolute' })
  for (const root of settings.roots) root.path = resolve(root.path)
  if (new Set(settings.roots.map(root => root.name)).size !== settings.roots.length || new Set(settings.roots.map(root => root.path)).size !== settings.roots.length) {
    throw createError({ statusCode: 400, statusMessage: 'Library names and paths must be unique' })
  }
  db().prepare('INSERT INTO settings VALUES(1,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value').run(JSON.stringify(settings))
  return settings
})
