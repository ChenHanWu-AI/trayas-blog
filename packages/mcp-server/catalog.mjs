import { readFile } from 'node:fs/promises'

const file = new URL('../../dist/mcp-index.json', import.meta.url)

export async function loadCatalog() {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'))
    if (data.version !== 1 || !Array.isArray(data.zh?.articles) || !Array.isArray(data.en?.articles)) throw Error()
    return data
  } catch {
    throw new Error('Public catalog unavailable. Run npm run check in the blog root.')
  }
}

export function find(items, id) {
  const item = items.find(entry => entry.id === id)
  if (!item) throw new Error('No matching published entry')
  return item
}

export function summary({ id, lang, title, url, summary, date, updated, tags, column, series, order, reader }) {
  return { id, lang, title, url, summary, date, updated, tags, column, series, order, reader }
}

export function page(items, { offset = 0, limit = 10 }) {
  const end = offset + limit
  return { total: items.length, items: items.slice(offset, end), nextOffset: end < items.length ? end : null }
}

export function article(post, { offset = 0, length = 8000 }) {
  const chars = Array.from(post.text)
  const end = offset + length
  return { ...summary(post), text: chars.slice(offset, end).join(''), totalChars: chars.length,
    nextOffset: end < chars.length ? end : null }
}
