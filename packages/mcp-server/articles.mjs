import { register, id, chunk } from './tools.mjs';
import { find, article } from './catalog.mjs';

export function articles(server) {
  register(
    server,
    'get_article',
    'Read a published Markdown article. Offset and length count Unicode code points.',
    { id, ...chunk },
    (site, args) => article(find(site.articles, args.id), args),
  );
  register(
    server,
    'get_translation',
    'Read the opposite language version. lang is the source language.',
    { id, ...chunk },
    (site, args, data) => {
      const source = find(site.articles, args.id);
      const target = data[args.lang === 'zh' ? 'en' : 'zh'];
      return { ...article(find(target.articles, args.id), args), originalUrl: source.url };
    },
  );
}
