import { z } from 'zod'
import { register, pagination, slug } from './tools.mjs'
import { summary, page } from './catalog.mjs'
import { rank } from '../../src/lib/bm25s.mjs'

export function search(server) {
  register(server, 'search_articles', 'Search published articles in one language by BM25 score. All terms must match.',
    { query: z.string().trim().min(1).max(160), column: slug.optional(), ...pagination },
    ({ articles, retrieval }, args) => {
      const hits = rank(retrieval, args.query, Infinity,
        id => !args.column || articles[id].column === args.column)
        .map(({ id, score }) => ({ ...summary(articles[id]), score }))
      return page(hits, args)
    })
}
