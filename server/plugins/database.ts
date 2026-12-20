import { migrate } from '../database/catalogue'

export default defineNitroPlugin(async () => {
  await migrate()
})
