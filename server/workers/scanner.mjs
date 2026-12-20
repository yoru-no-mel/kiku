import { parentPort, workerData } from 'node:worker_threads'
import { DatabaseSync } from 'node:sqlite'
import { readdir, stat, mkdir, writeFile, rm, realpath } from 'node:fs/promises'
import { join, resolve, relative, extname, basename, sep } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as wait } from 'node:timers/promises'
import { load } from 'cheerio'
import { dlsiteLocale, rj } from '../../shared/provider'
import { readDlsiteCookies } from './dlsite-cookies.mjs'

const { databasePath, coverDir, kind, id, settings } = workerData
const db = new DatabaseSync(databasePath)
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;')
const controller = new AbortController()
const signal = controller.signal
parentPort.on('message', () => controller.abort())
const locale = dlsiteLocale(settings.language)
let dlsiteCookies = ''
const counts = { added: 0, updated: 0, skipped: 0, failed: 0 }
const log = (message, count) => {
  if (count) counts[count]++
  parentPort.postMessage({ message, counts })
}
const order = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })
const inspect = promisify(execFile)
const media = /\.(mp3|ogg|opus|wav|aac|flac|m4a|mka|mp4|mkv|webm)$/i
const subs = /\.(lrc|srt|vtt|ass)$/i

async function request(url, redirects = 0) {
  for (let attempt = 0; ; attempt++) {
    let response
    const headers = { 'User-Agent': 'Kiku Audio Library/0.1' }
    if (dlsiteCookies && new URL(url).origin === 'https://www.dlsite.com') headers.Cookie = dlsiteCookies
    try {
      response = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(settings.timeout * 1000)]),
        headers,
        redirect: headers.Cookie ? 'manual' : 'follow',
      })
    } catch (error) {
      signal.throwIfAborted()
      if (attempt >= settings.retries) throw error
      await wait(settings.delay * 1000, undefined, { signal })
      continue
    }
    if (response.status >= 300 && response.status < 400 && headers.Cookie) {
      const location = response.headers.get('location')
      await response.body?.cancel()
      if (!location || redirects >= 5) throw new Error('DLsite redirect could not be followed')
      const destination = new URL(location, url)
      if (destination.protocol !== 'https:' || destination.hostname !== 'www.dlsite.com') throw new Error('Unexpected DLsite redirect')
      return request(destination, redirects + 1)
    }
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error('HTTP ' + response.status)
    }
    return response
  }
}

function number(value) {
  return Number(String(value ?? '').replaceAll(',', '').match(/\d+(?:\.\d+)?/)?.[0] || 0)
}
function names(value) {
  if (!Array.isArray(value)) return []
  return [...new Set(value.map(item => typeof item === 'string' ? item : item?.name).filter(item => typeof item === 'string' && item.trim()).map(item => item.trim()))]
}
function dlsiteProduct($, code) {
  for (const node of $('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse($(node).text())
      if (data['@type'] === 'Product' && data.sku === code) return data
    } catch { /* Other structured data does not describe this work. */ }
  }
  return {}
}

async function dlsite(id, requestedSite) {
  const code = rj(id)
  const productPath = site => `https://www.dlsite.com/${site}/work/=/product_id/${code}.html/?locale=${locale}`
  let response = await request(productPath(requestedSite))
  const site = new URL(response.url).pathname.match(/^\/([a-z]+)\/work\//)?.[1] ?? requestedSite
  // A redirect from another storefront can drop the requested locale.
  if (site !== requestedSite && new URL(response.url).searchParams.get('locale') !== locale) {
    await response.body?.cancel()
    response = await request(productPath(site))
  }
  const $ = load(await response.text())
  const product = dlsiteProduct($, code)
  const title = (typeof product.name === 'string' && product.name.trim()) || $('#work_name').text().trim()
  if (!title) throw new Error('Product details unavailable')
  const outline = $('#work_outline, .c-productInfoPc__list--outline')
  const field = label => {
    const element = outline.find('dt, th').filter((_, node) => label.test($(node).text().trim())).first()
    return element.next('dd, td')
  }
  const links = elements => elements.map((_, element) => $(element).text().trim()).get()
  const actorRow = field(/声優|voice actors?|配音|聲優|성우|synchronsprecher|acteur.*voix|locutor/i)
  const tagLinks = outline.find('.main_genre a, a[href*="/genre/"]')
  const releaseRow = outline.find('a[href*="/year/"][href*="/mon/"][href*="/day/"]').first()
  const date = releaseRow.attr('href')?.match(/\/year\/(\d{4})\/mon\/(\d{1,2})\/day\/(\d{1,2})/)
    ?? field(/販売日|発売日|release date|發售日|发售日|판매일/i).text().match(/(20\d{2})[\/-年](\d{1,2})[\/-月](\d{1,2})/)
  const original = outline.find('a[href*="/product_id/"]').filter((_, link) =>
    /original|原作|原版|翻訳元/i.test($(link).closest('tr, .c-productInfo__item').text()),
  ).first().attr('href')?.match(/RJ(\d+)/i)?.[1]
  let stats = {}
  for (const storefront of new Set([site, requestedSite])) {
    try {
      const result = await (await request(`https://www.dlsite.com/${storefront}/product/info/ajax?product_id=${code}&cdn_cache_min=1`)).json()
      if (result[code] && typeof result[code] === 'object') {
        stats = result[code]
        break
      }
    } catch { signal.throwIfAborted() }
  }
  const restricted = $('.p-restricted').length > 0
  const image = Array.isArray(product.image) ? product.image[0] : product.image || $('meta[property="og:image"]').attr('content')
  return {
    provider: 'DLsite', site, restricted, title,
    circle: typeof product.brand?.name === 'string' ? product.brand.name.trim() : $('span.maker_name a, .c-productInfo__makerName').first().text().trim(),
    actors: names(links(actorRow.find('a, [data-creator]'))), tags: names(links(tagLinks)),
    release: date ? date[1] + '-' + date[2].padStart(2, '0') + '-' + date[3].padStart(2, '0') : '',
    adult: /SexualContentConsideration/.test(String(product.hasAdultConsideration)) || /^(maniax|aix)$/.test(site),
    image: typeof image === 'string' && /modpub\/images2\/work\//.test(image) ? image : undefined,
    original: Number(original) || undefined,
    price: number(stats.price ?? product.offers?.price ?? $('.price').first().text()), sales: number(stats.dl_count),
    average: number(stats.rate_average_2dp ?? stats.rate_average ?? product.aggregateRating?.ratingValue),
    ratings: number(stats.rate_count ?? product.aggregateRating?.ratingCount), reviews: number(stats.review_count),
    breakdown: Array.isArray(stats.rate_count_detail)
      ? [1, 2, 3, 4, 5].map(star => number(stats.rate_count_detail.find(item => Number(item.review_point) === star)?.count)) : [],
  }
}
async function asmr(id) {
  const data = await (await request('https://api.asmr.one/api/workInfo/' + rj(id))).json()
  if (typeof data.title !== 'string' || !data.title.trim()) throw new Error('ASMR.one product details unavailable')
  return {
    provider: 'ASMR.one', title: data.title, circle: data.circle?.name || '', actors: names(data.vas), tags: names(data.tags),
    release: typeof data.release === 'string' ? data.release : '', adult: Boolean(data.nsfw),
    image: data.mainCoverUrl, original: Number(String(data.original_workno ?? '').replace(/^RJ/i, '')) || undefined, price: number(data.price), sales: number(data.dl_count),
    average: number(data.rate_average_2dp ?? data.rate_average), ratings: number(data.rate_count),
    reviews: number(data.review_count), breakdown: [],
  }
}
async function hvdb(id) {
  const $ = load(await (await request('https://hvdb.me/Dashboard/WorkDetails/' + id)).text())
  const link = $('a[href*="/product_id/"]').first()
  const title = link.text().trim()
  if (!title || /^RJ\d+$/i.test(title)) throw new Error('HVDB product details unavailable')
  return {
    provider: 'HVDB', title, circle: $('a[href*="Circle"]').first().text().trim(),
    actors: names($('a[href*="VoiceActor"]').map((_, element) => $(element).text()).get()),
    tags: names($('a[href*="/Tag"]').map((_, element) => $(element).text()).get()),
    release: '', adult: /\/maniax\//.test(link.attr('href') || ''),
    price: 0, sales: 0, average: 0, ratings: 0, reviews: 0, breakdown: [],
  }
}
async function metadata(id) {
  const providers = [
    ['DLsite', () => dlsite(id, 'maniax')],
    ['DLsite home', () => dlsite(id, 'home')],
    ['ASMR.one', () => asmr(id)],
    ['HVDB', () => hvdb(id)],
  ]
  for (const [name, provider] of providers) {
    signal.throwIfAborted()
    try {
      const info = await provider()
      if (!info.actors.length && info.image && !info.restricted) {
        try { info.actors = (await hvdb(id)).actors } catch { signal.throwIfAborted() }
      }
      log(rj(id) + ': metadata from ' + info.provider)
      if (info.restricted) log(rj(id) + ': DLsite withheld some details; retained existing artwork and file information')
      return info
    } catch (error) {
      signal.throwIfAborted()
      log(rj(id) + ': ' + name + ' — ' + error.message)
    }
  }
  throw new Error('No metadata provider returned details')
}

async function artwork(id, preferred, original) {
  const base = code => {
    const folder = (Math.ceil(code / 1000) * 1000).toString().padStart(rj(code).length - 2, '0')
    return `https://img.dlsite.jp/modpub/images2/work/doujin/RJ${folder}/${rj(code)}`
  }
  for (const [variant, suffix] of [['main', 'img_main'], ['sample', 'img_smp1'], ['small', 'img_240x240']]) {
    const destination = join(coverDir, id + '-' + variant)
    if (await stat(destination).catch(() => null)) continue
    const candidates = [base(id) + '_' + suffix + '.jpg', base(id) + '_' + suffix + '.webp']
    if (variant === 'main') candidates.push('https://api.asmr.one/api/cover/' + rj(id))
    if (variant === 'main' && typeof preferred === 'string') candidates.unshift(preferred.replace(/^\/\//, 'https://'))
    if (Number.isSafeInteger(original) && original > 0 && original !== id) candidates.unshift(base(original) + '_' + suffix + '.jpg', base(original) + '_' + suffix + '.webp')
    for (const candidate of candidates) {
      try {
        const url = new URL(candidate)
        if (!['img.dlsite.jp', 'www.dlsite.com', 'api.asmr.one'].includes(url.hostname) || url.protocol !== 'https:') continue
        const response = await request(url)
        if (!/^image\/(jpeg|webp|png)(;|$)/i.test(response.headers.get('content-type') || '')) {
          await response.body?.cancel()
          continue
        }
        const bytes = Buffer.from(await response.arrayBuffer())
        if (!bytes.length) continue
        await mkdir(coverDir, { recursive: true })
        await writeFile(destination, bytes)
        break
      } catch { signal.throwIfAborted() }
    }
    if (variant === 'main' && !(await stat(destination).catch(() => null))) break
  }
  db.prepare('UPDATE works SET cover=? WHERE id=?').run(Number(Boolean(await stat(join(coverDir, id + '-main')).catch(() => null))), id)
}
async function discover(base, dir, remaining, found, root) {
  signal.throwIfAborted()
  for (const entry of (await readdir(dir, { withFileTypes: true })).sort(order)) {
    signal.throwIfAborted()
    if (!entry.isDirectory()) continue
    const path = join(dir, entry.name)
    const match = entry.name.match(/RJ(\d+)/)
    if (match) {
      const id = Number(match[1])
      if (!Number.isSafeInteger(id) || !id) continue
      const existing = found.get(id)
      if (existing) log(rj(id) + ': duplicate folders — ' + existing.path + ' & ' + path)
      else found.set(id, { id, path, root, directory: relative(base, path), title: entry.name, modified: Math.trunc((await stat(path)).mtimeMs) })
    } else if (remaining > 1) {
      await discover(base, path, remaining - 1, found, root)
    }
  }
}
async function localInfo(id, folder) {
  const old = new Map(db.prepare('SELECT * FROM media_info WHERE work=?').all(id).map(entry => [entry.path, entry]))
  const entries = []
  let subtitles = false
  async function walk(dir) {
    signal.throwIfAborted()
    for (const entry of (await readdir(dir, { withFileTypes: true })).sort(order)) {
      signal.throwIfAborted()
      const path = join(dir, entry.name)
      if (entry.isDirectory()) await walk(path)
      else if (entry.isFile()) {
        if (subs.test(entry.name)) subtitles = true
        if (!media.test(entry.name)) continue
        const file = relative(folder, path).split(sep).join('/')
        const modified = (await stat(path)).mtimeMs
        const cached = old.get(file)
        let duration = cached?.modified === modified ? cached.duration : null
        if (duration == null) {
          try {
            const { stdout } = await inspect('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', path], { signal, timeout: 30_000 })
            const parsed = Number(stdout.trim())
            if (Number.isFinite(parsed) && parsed > 0) duration = parsed
          } catch (error) {
            signal.throwIfAborted()
            if (error.code === 'ENOENT') throw new Error('FFprobe is required for media durations')
            log(rj(id) + ': could not read duration for ' + file)
          }
        }
        entries.push({ file, modified, duration })
      }
    }
  }
  await walk(folder)
  const stems = new Map()
  for (const { file, duration } of entries) {
    if (/なし|無し|no|体験|反転/i.test(file)) continue
    const stem = basename(file, extname(file)).normalize('NFKC').toLowerCase().replace(/[\s_\-.、。]/g, '')
    if (!stems.get(stem)) stems.set(stem, duration || 0)
  }
  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare('DELETE FROM media_info WHERE work=?').run(id)
    const insert = db.prepare('INSERT INTO media_info VALUES(?,?,?,?)')
    for (const { file, modified, duration } of entries) insert.run(id, file, modified, duration)
    db.prepare('UPDATE works SET duration=?, subtitles=? WHERE id=?')
      .run(Math.round([...stems.values()].reduce((sum, value) => sum + value, 0)), Number(subtitles), id)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
async function refresh(work) {
  const info = await metadata(work.id)
  const restricted = info.restricted ?? Boolean(work.dlsite_restricted)
  db.prepare(`UPDATE works SET title=?,circle=?,tags=?,actors=?,release=?,adult=?,price=?,
    sales=?,average=?,ratings=?,reviews=?,breakdown=?,dlsite_site=?,dlsite_restricted=? WHERE id=?`).run(
    info.title, info.circle || work.circle, info.restricted ? work.tags ?? '[]' : JSON.stringify(info.tags),
    info.restricted ? work.actors ?? '[]' : JSON.stringify(info.actors), info.release || work.release || '',
    Number(info.adult), info.price, info.sales, info.average, info.ratings, info.reviews, JSON.stringify(info.breakdown),
    info.site || work.dlsite_site || '', Number(restricted), work.id,
  )
  if (!restricted) await artwork(work.id, info.image, info.original)
}
async function each(items, handler) {
  let index = 0
  await Promise.all(Array.from({ length: Math.min(items.length, settings.parallel) }, async () => {
    while (!signal.aborted && index < items.length) {
      const item = items[index++]
      try { await handler(item) } catch (error) {
        if (!signal.aborted) log(rj(item.id) + ': ' + error.message, 'failed')
      }
    }
  }))
  signal.throwIfAborted()
}
async function run() {
  if (kind === 'refresh' || (kind === 'scan' && settings.online)) {
    try { dlsiteCookies = await readDlsiteCookies(settings.dlsiteCookies, locale) }
    catch { log('Could not read DLsite cookies; continuing without them') }
  }
  const roots = new Map(settings.roots.map(root => [root.name, root.path]))
  const works = db.prepare('SELECT * FROM works ORDER BY id').all()
  if (kind === 'refresh') {
    const selected = id ? works.filter(work => work.id === id) : works
    await each(selected, async work => { await refresh(work); log(rj(work.id) + ': refreshed metadata', 'updated') })
    return
  }
  if (kind === 'files') {
    await each(works, async work => {
      const base = roots.get(work.root)
      if (!base) return log(rj(work.id) + ': root not configured', 'skipped')
      const folder = await realpath(resolve(base, work.directory))
      if (!folder.startsWith((await realpath(base)).replace(/\/$/, '') + sep)) throw new Error('Work folder is outside its root')
      await localInfo(work.id, folder)
      log(rj(work.id) + ': inspected files', 'updated')
    })
    return
  }
  if (!settings.skipCleanup) {
    for (const work of works) {
      signal.throwIfAborted()
      const root = roots.get(work.root)
      const present = root && await stat(resolve(root, work.directory)).catch(error => {
        if (['ENOENT', 'ENOTDIR'].includes(error.code)) return null
        throw error
      })
      if (present?.isDirectory()) continue
      db.prepare('DELETE FROM works WHERE id=?').run(work.id)
      for (const variant of ['main', 'sample', 'small']) await rm(join(coverDir, work.id + '-' + variant), { force: true })
      log(rj(work.id) + ': removed missing entry')
    }
  }
  const found = new Map()
  for (const [name, path] of roots) {
    log('Searching ' + name)
    await discover(path, path, settings.depth, found, name)
  }
  await each([...found.values()], async entry => {
    const existing = db.prepare('SELECT * FROM works WHERE id=?').get(entry.id)
    if (existing) {
      if (settings.online && (!existing.title || existing.title === rj(entry.id) || existing.title === entry.title || existing.circle === 'Unknown' || !existing.circle)) {
        await refresh(existing)
        log(rj(entry.id) + ': refreshed metadata', 'updated')
      } else if (settings.online && !existing.cover && !existing.dlsite_restricted) {
        await artwork(entry.id)
        log(rj(entry.id) + ': checked artwork', 'updated')
      } else log(rj(entry.id) + ': already indexed', 'skipped')
      return
    }
    db.prepare('INSERT INTO works(id,root,directory,title,modified) VALUES(?,?,?,?,?)')
      .run(entry.id, entry.root, entry.directory, entry.title, entry.modified)
    log(rj(entry.id) + ': added to library', 'added')
    await localInfo(entry.id, entry.path)
    if (settings.online) await refresh({ id: entry.id, circle: 'Unknown' })
  })
}
async function main() {
  try {
    await run()
    parentPort.postMessage({ state: 'completed', counts })
  } catch (error) {
    parentPort.postMessage({ state: signal.aborted ? 'cancelled' : 'failed', message: error.message, counts })
  } finally {
    parentPort.close()
    db.close()
  }
}
main().catch(error => { process.nextTick(() => { throw error }) })
