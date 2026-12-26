import { register, id, slug, pagination } from './tools.mjs';
import { find, page, summary } from './catalog.mjs';

export function references(server) {
  register(
    server,
    'get_sources',
    'List author-declared sources without visiting any URLs.',
    { id, ...pagination },
    ({ articles }, args) => {
      const post = find(articles, args.id);
      return { article: summary(post), ...page(post.sources, args) };
    },
  );
  register(
    server,
    'list_solutions',
    'List solutions that have published articles. Optional taxonomy ID filters.',
    { industry: slug.optional(), platform: slug.optional(), ...pagination },
    ({ solutions }, args) =>
      page(
        solutions.filter(
          (s) =>
            (!args.industry || args.industry === s.industry) &&
            (!args.platform || s.platforms.includes(args.platform)),
        ),
        args,
      ),
  );
  register(
    server,
    'get_solution',
    'Read a solution and browse its linked articles.',
    { id: slug, ...pagination },
    ({ solutions, articles }, args) => ({
      ...find(solutions, args.id),
      articles: page(articles.filter((a) => a.solutions.includes(args.id)).map(summary), args),
    }),
  );
}
