import { subscribe } from '../../services/jobs'
export default defineEventHandler(event => {
  const stream = createEventStream(event)
  const unsubscribe = subscribe(job => { void stream.push(JSON.stringify(job)).catch(() => unsubscribe()) })
  const timer = setInterval(() => { void stream.push({ event: 'heartbeat', data: '' }).catch(() => {}) }, 15_000)
  stream.onClosed(() => { clearInterval(timer); unsubscribe() })
  return stream.send()
})
