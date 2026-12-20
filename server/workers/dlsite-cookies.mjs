import { readFile, stat } from 'node:fs/promises'

const domainAllowed = domain => !domain || /(^|\.)dlsite\.com$/i.test(domain)
const validName = /^[!#$%&'*+.^_`|~\dA-Za-z-]+$/

export async function readDlsiteCookies(path, locale) {
  const file = path || 'cookie.txt'
  const info = await stat(file).catch(error => {
    if (!path && error.code === 'ENOENT') return null
    throw error
  })
  if (!info) return ''
  if (info.size > 1_000_000) throw new Error('DLsite cookie file is too large')
  const contents = (await readFile(file, 'utf8')).trim()
  const cookies = new Map()
  const add = (name, value) => {
    if (typeof name === 'string' && validName.test(name) && typeof value === 'string' && !/[;\r\n\0]/.test(value)) cookies.set(name, value)
  }

  if (contents.startsWith('{') || contents.startsWith('[')) {
    const data = JSON.parse(contents)
    const items = Array.isArray(data) ? data : data.cookies
    if (Array.isArray(items)) {
      for (const item of items) {
        const expiry = item?.expirationDate ?? item?.expires
        if (item && domainAllowed(item.domain) && (!expiry || expiry < 0 || Number(expiry) > Date.now() / 1000)) add(item.name, item.value)
      }
    } else {
      for (const [name, value] of Object.entries(data)) add(name, value)
    }
  } else if (contents.includes('\t')) {
    for (const line of contents.split(/\r?\n/)) {
      const [domain, , , , expires, name, value] = line.replace(/^#HttpOnly_/, '').split('\t')
      if (domain && !domain.startsWith('#') && domainAllowed(domain) && (Number(expires) === 0 || Number(expires) > Date.now() / 1000)) add(name, value)
    }
  } else {
    for (const pair of contents.replace(/^Cookie:\s*/i, '').split(';')) {
      const separator = pair.indexOf('=')
      if (separator > 0) add(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim())
    }
  }

  cookies.set('locale', locale)
  return [...cookies].map(([name, value]) => name + '=' + value).join('; ')
}
