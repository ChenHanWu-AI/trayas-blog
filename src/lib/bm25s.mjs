// Shared by Astro, the browser and Node MCP. No runtime package or model.
// BM25S eager sparse scoring, https://arxiv.org/abs/2407.03618
export const normalize = value => value.normalize('NFKC').toLowerCase()
const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('zh', { granularity: 'word' }) : null

export function tokenize(text) {
  const tokens = []
  // Match Han runs separately so adjacent English identifiers stay intact.
  for (const [part] of normalize(text).matchAll(/\p{Script=Han}+|[\p{Script=Latin}\p{N}]+(?:[._-][\p{Script=Latin}\p{N}]+)*(?:\+\+|#)?/gu)) {
    if (!/^\p{Script=Han}/u.test(part)) tokens.push(part)
    else if (!segmenter) { for (const char of part) tokens.push(char) }
    else for (const word of segmenter.segment(part)) tokens.push(word.segment)
  }
  return tokens
}

export function plainText(markdown) {
  return markdown.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, ' ').replace(/[*>\x60~|]/g, ' ')
    .replace(/\s+/g, ' ').trim()
}

export function articleRow(post) {
  const description = [...new Set([post.description, post.summary].filter(Boolean))].join(' ')
  return { title: post.title, tags: post.tags, description, body: plainText(post.text) }
}

function fields(row) {
  return [row.title, row.tags.join(' '), row.description || '', row.body || '']
}

// Lucene-style BM25 term contribution (without the constant k1 + 1).
export function contribution(tf, length, average, count, df, k1 = 1.2, b = 0.75) {
  const idf = Math.log1p((count - df + 0.5) / (df + 0.5))
  return idf * tf / (tf + k1 * (1 - b + b * length / average))
}

const weights = [4, 2.5, 1.5, 1]
export function buildIndex(rows) {
  const matrix = new Map()
  const docs = rows.map(fields)
  for (const [field, weight] of weights.entries()) {
    const counts = docs.map(doc => {
      const terms = tokenize(doc[field])
      const tf = new Map()
      for (const term of terms) tf.set(term, (tf.get(term) || 0) + 1)
      return { length: terms.length, tf }
    })
    const avg = counts.reduce((sum, doc) => sum + doc.length, 0) / rows.length || 1
    const df = new Map()
    for (const { tf } of counts) {
      for (const term of tf.keys()) df.set(term, (df.get(term) || 0) + 1)
    }
    counts.forEach(({ length, tf }, id) => {
      for (const [term, freq] of tf) {
        if (!matrix.has(term)) matrix.set(term, new Map())
        const column = matrix.get(term)
        const score = weight * contribution(freq, length, avg, rows.length, df.get(term))
        column.set(id, (column.get(id) || 0) + score)
      }
    })
  }
  // One column per term, alternating document ordinal and precomputed score.
  return Object.fromEntries(Array.from(matrix, ([term, column]) => [
    term, [...column].sort(([a], [b]) => a - b).flatMap(([id, score]) => [id, +score.toPrecision(8)]),
  ]))
}

async function digest(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data))
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')
}

export async function serialize(rows) {
  const columns = buildIndex(rows)
  return { version: 1, columns, checksum: await digest([rows.map(fields), columns]) }
}

export async function prepare(rows, saved) {
  if (saved?.version === 1 && saved.columns && globalThis.crypto?.subtle &&
      saved.checksum === await digest([rows.map(fields), saved.columns])) {
    return { rows, columns: saved.columns, precomputed: true }
  }
  // Recompute only from the caller's current public rows, never stale postings.
  return { rows, columns: buildIndex(rows), precomputed: false }
}

export function rank({ rows, columns }, query, limit = Infinity, accept = () => true) {
  const text = normalize(query.trim())
  if (!text) return []
  const terms = tokenize(text)
  // Operators and punctuation are literal, never interpreted as a query language.
  const parts = [...new Set(text.split(/\s+/))]
  const literal = /\S[|*\\&]\S/u.test(text) || parts.some(part => !/[\p{Script=Han}\p{Script=Latin}\p{N}]/u.test(part))
  const tokens = literal ? [] : [...new Set(terms)]
  const scores = new Map()
  const lists = tokens.map(t => Object.hasOwn(columns, t) ? columns[t] : []).sort((a,b) => a.length - b.length)
  // Start at the rarest term. Every distinct query term must occur.
  if (lists[0]?.length) {
    for (let i = 0; i < lists.length; i++) {
      const list = lists[i]
      for (let j = 0; j < list.length; j += 2) {
        const id = list[j]
        const hit = scores.get(id)
        if (!i) scores.set(id, { id, score: list[j + 1], matched: 1 })
        else if (hit?.matched === i) {
          hit.score += list[j + 1]
          hit.matched++
        }
      }
    }
  }
  const hits = [...scores.values()].filter(hit => hit.matched === tokens.length && accept(hit.id))
  // Keep type-ahead, symbols and unsegmented substrings usable on a lexical miss.
  if (!hits.length) {
    rows.forEach((row, id) => {
      if (!accept(id)) return
      const values = fields(row).map(normalize)
      let score = 0
      for (const part of parts) {
        const field = values.findIndex(value => value.includes(part))
        if (field < 0) return
        score += weights[field]
      }
      hits.push({ id, score, matched: 0 })
    })
  }
  return hits.sort((a,b) => b.score - a.score || a.id - b.id).slice(0, limit)
}
