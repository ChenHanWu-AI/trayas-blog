import { register, id, pagination } from './tools.mjs';
import { find, page, summary } from './catalog.mjs';

export function related(server) {
  register(
    server,
    'get_related_articles',
    'Find related public articles and explain each match.',
    { id, ...pagination },
    ({ articles, series }, args) => {
      const source = find(articles, args.id);
      const matches = [];
      for (const post of articles) {
        if (post.id === source.id) continue;
        const reasons = [];
        if (
          (source.series ?? series.id) === (post.series ?? series.id) &&
          (source.related.includes(post.order) || post.related.includes(source.order))
        )
          reasons.push('linked chapter');
        if (source.solutions.some((s) => post.solutions.includes(s))) reasons.push('shared solution');
        if (source.series && source.series === post.series) reasons.push('same series');
        if (source.tags.some((t) => post.tags.includes(t))) reasons.push('shared tag');
        if (reasons.length) matches.push({ ...summary(post), reasons });
      }
      return page(
        matches.sort((a, b) => b.reasons.length - a.reasons.length),
        args,
      );
    },
  );
}
