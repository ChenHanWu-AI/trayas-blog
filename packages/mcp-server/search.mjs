import { z } from 'zod';
import { register, pagination, slug, id, chunk } from './tools.mjs';
import { summary, page, find } from './catalog.mjs';
import { searchBoth, chunkHits } from '../../src/lib/chunks.mjs';

const filter = { query: z.string().trim().min(1).max(160), column: slug.optional(), ...pagination };
const selector = { id, part: z.number().int().nonnegative() };
function info(post, part, c) {
  return {
    id: post.id,
    part,
    path: c.path,
    url: post.url + (c.anchor ? '#' + encodeURIComponent(c.anchor) : ''),
  };
}
function parts(site, args) {
  const post = find(site.articles, args.id);
  const chunks = site.retrieval.rows[site.articles.indexOf(post)].chunks;
  if (!chunks[args.part]) throw Error('Unknown article section');
  return { post, chunks };
}
export function search(server) {
  register(
    server,
    'search_articles',
    'Search published articles by reciprocal rank fusion.',
    filter,
    ({ articles, retrieval }, args) =>
      page(
        searchBoth(retrieval, args.query, (i) => !args.column || articles[i].column === args.column).map(
          ({ id, fusion, fragment, weak, sections }) => ({
            ...summary(articles[id]),
            score: fusion,
            weak,
            sections: sections.map((s) => ({
              title: s.path,
              weak: s.weak,
              url: articles[id].url + '#' + encodeURIComponent(s.anchor),
            })),
            sectionUrl: fragment ? articles[id].url + fragment : undefined,
          }),
        ),
        args,
      ),
  );
  register(
    server,
    'search_chunks',
    'Find passages with zero-based part numbers and source links.',
    filter,
    ({ articles, retrieval }, args) =>
      page(
        chunkHits(retrieval, args.query, (i) => !args.column || articles[i].column === args.column).map(
          ({ id, part, score, weak }) => {
            const c = retrieval.rows[id].chunks[part];
            return { ...info(articles[id], part, c), score, weak, excerpt: c.text.slice(0, 240) };
          },
        ),
        args,
      ),
  );
  register(
    server,
    'get_chunk',
    'Read one Markdown passage from search_chunks.',
    { ...selector, ...chunk },
    (site, args) => {
      const { post, chunks } = parts(site, args);
      const c = chunks[args.part],
        chars = Array.from(c.text),
        end = args.offset + args.length;
      return {
        ...info(post, args.part, c),
        text: chars.slice(args.offset, end).join(''),
        nextOffset: end < chars.length ? end : null,
      };
    },
  );
  register(
    server,
    'get_chunk_context',
    'Read a passage and adjacent passages in source order.',
    { ...selector, radius: z.number().int().min(0).max(2).default(1) },
    (site, args) => {
      const { post, chunks } = parts(site, args);
      const start = Math.max(0, args.part - args.radius);
      return {
        items: chunks.slice(start, args.part + args.radius + 1).map((c, i) => ({
          ...info(post, start + i, c),
          text: c.text.slice(0, 4000),
          truncated: c.text.length > 4000,
        })),
      };
    },
  );
}
