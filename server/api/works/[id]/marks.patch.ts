import { db, getWork, idFrom } from '../../../database/catalogue'
import { marksSchema } from '#shared/library'
export default defineEventHandler(async event => {
  const id = idFrom(getRouterParam(event, 'id'))
  const input = await readValidatedBody(event, marksSchema.partial().strict().parse)
  const current = getWork(id).marks
  const next = { ...current, ...input }
  if (Object.keys(input).length && Object.keys(input).some(key => input[key as keyof typeof input] !== current[key as keyof typeof current])) {
    db().prepare(`INSERT INTO marks(work,favourite,stars,review,status,edited) VALUES(?,?,?,?,?,?)
      ON CONFLICT(work) DO UPDATE SET favourite=excluded.favourite,stars=excluded.stars,
      review=excluded.review,status=excluded.status,edited=excluded.edited`)
      .run(id, Number(next.favourite), next.stars, next.review, next.status, Date.now())
    return next
  }
  return current
})
