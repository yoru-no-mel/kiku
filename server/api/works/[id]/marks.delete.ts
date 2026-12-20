import { db, idFrom } from '../../../database/catalogue'
import { emptyMarks } from '#shared/library'
export default defineEventHandler(event => {
  db().prepare('DELETE FROM marks WHERE work=?').run(idFrom(getRouterParam(event, 'id')))
  return emptyMarks
})
