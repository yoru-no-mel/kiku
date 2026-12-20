import { jobStatus } from '../../services/jobs'
export default defineEventHandler(() => jobStatus())
