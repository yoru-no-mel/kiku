import { idFrom } from '../../../database/catalogue'
import { listFiles } from '../../../services/files'
export default defineEventHandler(event => listFiles(idFrom(getRouterParam(event, 'id'))))
