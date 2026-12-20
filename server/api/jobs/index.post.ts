import { z } from 'zod'
import { getWork } from '../../database/catalogue'
import { startJob } from '../../services/jobs'
const schema = z.object({ kind: z.enum(['scan', 'files', 'refresh']), id: z.number().int().positive().optional() })
export default defineEventHandler(async event => {
  const { kind, id } = await readValidatedBody(event, schema.parse)
  if (id !== undefined) {
    if (kind !== 'refresh') throw createError({ statusCode: 400, statusMessage: 'Only metadata refresh accepts a work ID' })
    getWork(id)
  }
  setResponseStatus(event, 202)
  return startJob(kind, id)
})
