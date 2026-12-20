import { db } from '../../database/catalogue'
export default defineEventHandler(event => {
  const excluded = String(getQuery(event).exclude || '').split(',').slice(0, 3).map(Number).filter(Number.isSafeInteger)
  const ids = db().prepare('SELECT id FROM works').all().map(row => Number(row.id)).filter(id => !excluded.includes(id))
  const id = ids[Math.floor(Math.random() * ids.length)]
  if (!id) throw createError({ statusCode: 404, statusMessage: 'No other works are available' })
  return { id }
})
