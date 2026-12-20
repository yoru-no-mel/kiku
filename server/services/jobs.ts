import { Worker } from 'node:worker_threads'
import { resolve } from 'node:path'
import { dataDir, databasePath, getSettings } from '../database/catalogue'
import type { Job } from '#shared/library'

export const coverDir = resolve(dataDir, 'covers')
const emptyCounts = () => ({ added: 0, updated: 0, skipped: 0, failed: 0 })
let job: Job = { state: 'idle', logs: [], counts: emptyCounts() }
let worker: Worker | undefined
let stopping = false
const listeners = new Set<(snapshot: Job) => void>()
export const jobStatus = () => job

function publish() {
  for (const listener of listeners) listener(job)
}

export function subscribe(listener: (snapshot: Job) => void) {
  listeners.add(listener)
  listener(job)
  return () => { listeners.delete(listener) }
}

export async function startJob(kind: NonNullable<Job['kind']>, id?: number) {
  if (job.state === 'running') throw createError({ statusCode: 409, statusMessage: 'A maintenance job is already running' })
  const settings = getSettings()
  job = { state: 'running', kind, id, logs: [], counts: emptyCounts() }
  stopping = false
  publish()
  try {
    const source = await useStorage('assets:kiku-worker').getItemRaw('scanner.cjs')
    if (!source) throw new Error('Scanner worker is missing from the build')
    const active = new Worker(typeof source === "string" ? source : Buffer.from(source as Uint8Array).toString("utf8"), { eval: true, workerData: { databasePath, coverDir, settings, kind, id } })
    worker = active
    if (stopping) active.postMessage('stop')
    active.on('message', message => {
      if (worker !== active) return
      if (message.message) job.logs = [...job.logs.slice(-299), message.message]
      job.counts = message.counts ?? job.counts
      if (message.state) {
        worker = undefined
        job.state = message.state
      }
      publish()
    })
    active.once('error', error => {
      if (worker !== active) return
      worker = undefined
      job.state = 'failed'
      job.logs.push(error.message)
      publish()
    })
    active.once('exit', code => {
      if (worker !== active) return
      worker = undefined
      job.state = 'failed'
      job.logs.push('Scanner exited unexpectedly (' + code + ')')
      publish()
    })
  } catch (error) {
    job.state = 'failed'
    job.logs.push(error instanceof Error ? error.message : String(error))
    publish()
  }
  return job
}

export function stopJob() {
  if (job.state === 'running') {
    stopping = true
    worker?.postMessage('stop')
  }
  return job
}
