import { queryWorks } from '../../database/catalogue'
export default defineEventHandler(event => queryWorks(getQuery(event)))
