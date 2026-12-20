const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]'])

export default defineEventHandler(event => {
  if (!event.path.startsWith('/api/')) return
  const host = getRequestHeader(event, 'host')
  let target: URL
  try {
    target = new URL('http://' + host)
    if (target.host !== host || !loopbackHosts.has(target.hostname)) throw new Error('Unexpected host')
  } catch {
    throw createError({ statusCode: 403, statusMessage: 'Kiku is available only on this device' })
  }
  const origin = getRequestHeader(event, 'origin')
  if (event.method !== 'GET' && event.method !== 'HEAD' && origin && origin !== target.origin) {
    throw createError({ statusCode: 403, statusMessage: 'Cross-origin writes are not allowed' })
  }
})
