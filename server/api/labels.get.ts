import { allWorks } from '../database/catalogue'
export default defineEventHandler(event => {
  const kind = getQuery(event).kind
  const matches = new Map<string, number>()
  for (const work of allWorks()) {
    const values = kind === 'circles' ? [work.circle] : kind === 'actors' ? work.actors : work.tags
    for (const name of new Set(values)) matches.set(name, (matches.get(name) ?? 0) + 1)
  }
  return [...matches].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
})
