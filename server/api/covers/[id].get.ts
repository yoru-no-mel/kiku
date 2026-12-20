import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { idFrom } from '../../database/catalogue'
import { coverDir } from '../../services/jobs'
export default defineEventHandler(async event => {
  const id = idFrom(getRouterParam(event, 'id'))
  const variant = getQuery(event).size
  const name = variant === 'small' || variant === 'sample' ? variant : 'main'
  const read = (size: string) => readFile(join(coverDir, id + '-' + size)).catch(() => null)
  const bytes = await read(name) ?? await read('main')
  if (!bytes) throw createError({ statusCode: 404, statusMessage: 'Artwork unavailable' })
  const mime = bytes[0] === 0x89 ? 'image/png' : bytes.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : 'image/jpeg'
  setResponseHeaders(event, { 'Content-Type': mime, 'Cache-Control': 'private, max-age=60', 'X-Content-Type-Options': 'nosniff' })
  return bytes
})
