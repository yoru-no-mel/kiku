import { getWork, idFrom, productUrl, getSettings } from '../../../database/catalogue'
export default defineEventHandler(event => {
  const work = getWork(idFrom(getRouterParam(event, 'id')))
  return { ...work, productUrl: productUrl(work.id, getSettings().language, work.adult) }
})
