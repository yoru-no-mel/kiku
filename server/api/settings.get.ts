import { getSettings } from '../database/catalogue'
export default defineEventHandler(() => getSettings())
