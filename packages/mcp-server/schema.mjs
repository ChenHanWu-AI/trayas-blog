import { z } from 'zod'
import { articleId } from '../../src/lib/article-id.mjs'

export const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
const url = z.httpUrl()
const label = z.string().trim().min(1)
const order = z.number().int().nonnegative()
const named = { id: slug, title: label, url }
const article = z.strictObject({
  id: z.string().regex(articleId), lang: z.enum(['zh', 'en']), column: slug,
  title: label, url, date: z.iso.datetime(), updated: z.iso.datetime().optional(),
  text: z.string(), summary: z.string(), tags: z.array(label),
  series: slug.optional(), order: order.optional(), reader: url.optional(),
  related: z.array(order), solutions: z.array(slug),
  sources: z.array(z.strictObject({ title: label, url })),
  draft: z.literal(false).optional(),
})
const site = z.strictObject({
  columns: z.array(z.strictObject({ id: slug, name: label, url })),
  series: z.strictObject(named),
  solutions: z.array(z.strictObject({
    ...named, summary: label, industry: slug, scenario: slug, platforms: z.array(slug),
  })),
  articles: z.array(article),
})
const schema = z.strictObject({ version: z.literal(1), zh: site, en: site })
const languages = ['zh', 'en']

function uniqueIds(items) {
  const ids = new Set(items.map(item => item.id))
  if (ids.size !== items.length) throw Error('Duplicate ID')
  return ids
}

export function parseCatalog(raw) {
  // Suppress the complete pair even if only one language was flagged.
  const hidden = new Set()
  for (const lang of languages) {
    for (const post of raw[lang].articles) {
      if (post.draft === true) hidden.add(post.id)
    }
  }
  for (const lang of languages) {
    raw[lang].articles = raw[lang].articles.filter(post => !hidden.has(post.id))
  }
  const data = schema.parse(raw)
  const origin = new URL(data.zh.series.url).origin
  if (data.zh.series.id !== data.en.series.id) throw Error('Series mismatch')
  const english = new Map(data.en.articles.map(post => [post.id, post]))
  if (data.zh.articles.length !== data.en.articles.length) throw Error('Missing translation')
  for (const lang of languages) {
    const current = data[lang]
    uniqueIds(current.articles)
    const base = origin + (lang === 'zh' ? '/' : '/en/')
    const seriesUrl = base + 'series/' + current.series.id + '/'
    if (current.series.url !== seriesUrl) throw Error('Invalid series URL')
    const columns = uniqueIds(current.columns)
    const projects = uniqueIds(current.solutions)
    const active = new Set()
    const chapters = new Set()
    for (const post of current.articles) {
      if (post.updated && Date.parse(post.updated) < Date.parse(post.date)) throw Error('Update precedes publication')
      if (post.url !== base + post.id + '/') throw Error('Invalid canonical URL')
      if (post.lang !== lang || !columns.has(post.column) || !post.id.startsWith(post.column + '/')) throw Error('Invalid article')
      if (post.series || post.order != null || post.reader) {
        if (post.series !== current.series.id || post.order == null || !post.reader || chapters.has(post.order)) throw Error('Invalid chapter')
        const reader = seriesUrl + String(post.order).padStart(2, '0') + '/'
        if (post.reader !== reader) throw Error('Invalid chapter reader URL')
        chapters.add(post.order)
      }
      if (new Set(post.solutions).size !== post.solutions.length) throw Error('Duplicate solution link')
      for (const id of post.solutions) {
        if (!projects.has(id)) throw Error('Missing solution')
        active.add(id)
      }
    }
    current.solutions = current.solutions.filter(item => active.has(item.id))
  }
  // Translations and project links may appear in different orders.
  for (const post of data.zh.articles) {
    const other = english.get(post.id)
    if (!other) throw Error('Missing translation')
    if (post.series !== other.series || post.order !== other.order) throw Error('Chapter mismatch')
    const ids = new Set(other.solutions)
    if (post.solutions.length !== ids.size || post.solutions.some(id => !ids.has(id))) {
      throw Error('Solution links mismatch')
    }
  }
  return data
}
