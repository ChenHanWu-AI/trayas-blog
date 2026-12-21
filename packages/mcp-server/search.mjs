import { z } from 'zod'
import { register, pagination, slug } from './tools.mjs'
import { summary, page } from './catalog.mjs'

const normalize = text => text.normalize('NFKC').toLowerCase()

export function search(server) {
  register(server, 'search_articles', 'Find published articles in one language. All space-separated terms must match.',
    { query: z.string().trim().min(1).max(160), column: slug.optional(), ...pagination },
    ({ articles }, args) => {
      const terms = [...new Set(normalize(args.query).split(/\s+/))]
      const hits = []
      for (const post of articles) {
        if (args.column && post.column !== args.column) continue
        const fields = [post.title, post.tags.join(' '), post.summary, post.text].map(normalize)
        const scores = terms.map(t => {
          const i = fields.findIndex(field => field.includes(t))
          return i < 0 ? 0 : [8, 4, 2, 1][i]
        })
        if (scores.every(Boolean)) hits.push({ ...summary(post), score: scores.reduce((a,b) => a+b, 0) })
      }
      return page(hits.sort((a,b) => b.score - a.score), args)
    })
}
