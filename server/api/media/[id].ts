import { createReadStream } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { idFrom } from '../../database/catalogue'
import { mediaFile } from '../../services/files'

const mime: Record<string, string> = {
  mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', aac: 'audio/aac', flac: 'audio/flac',
  m4a: 'audio/mp4', mka: 'audio/x-matroska', mp4: 'video/mp4', mkv: 'video/x-matroska', webm: 'video/webm',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf', vtt: 'text/vtt',
}

export default defineEventHandler(async event => {
  const query = getQuery(event)
  const { file, info } = await mediaFile(idFrom(getRouterParam(event, 'id')), String(query.path || ''))
  const extension = extname(file).slice(1).toLowerCase()
  setResponseHeaders(event, {
    'Content-Type': mime[extension] ?? 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  })
  if (query.download === '1') {
    setResponseHeader(event, 'Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(basename(file)).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16)))
  }
  const range = getRequestHeader(event, 'range')
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range)
    const start = match?.[1] ? Number(match[1]) : Math.max(0, info.size - Number(match?.[2]))
    const end = match?.[1] && match[2] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1
    if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || start < 0 || start > end || start >= info.size) {
      setResponseHeader(event, 'Content-Range', 'bytes */' + info.size)
      setResponseStatus(event, 416)
      return null
    }
    setResponseStatus(event, 206)
    setResponseHeaders(event, { 'Content-Range': `bytes ${start}-${end}/${info.size}`, 'Content-Length': String(end - start + 1) })
    if (event.method === 'HEAD') return null
    return sendStream(event, createReadStream(file, { start, end }))
  }
  if (query.download !== '1' && ['txt', 'lrc', 'srt', 'vtt', 'ass'].includes(extension) && info.size <= 8_000_000 && event.method !== 'HEAD') {
    const contents = await readFile(file)
    const encoding = contents[0] === 255 && contents[1] === 254 ? 'utf-16le' : contents[0] === 254 && contents[1] === 255 ? 'utf-16be' : 'utf-8'
    setResponseHeader(event, 'Accept-Ranges', 'none')
    try { return new TextDecoder(encoding, { fatal: true }).decode(contents) } catch { return new TextDecoder('shift_jis').decode(contents) }
  }
  setResponseHeader(event, 'Content-Length', info.size)
  if (event.method === 'HEAD') return null
  return sendStream(event, createReadStream(file))
})
