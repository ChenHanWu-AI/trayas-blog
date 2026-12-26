import { z } from 'zod';
import { register, chunk, pagination, slug } from './tools.mjs';
import { summary, page, article } from './catalog.mjs';

export function navigation(server) {
  register(
    server,
    'list_columns',
    'Browse site columns with public article counts.',
    pagination,
    ({ columns, articles }, args) =>
      page(
        columns.map((c) => ({
          ...c,
          count: articles.filter((a) => a.column === c.id).length,
        })),
        args,
      ),
  );

  register(
    server,
    'list_series',
    'List series with a page of published chapters in reading order.',
    pagination,
    ({ series, seriesList, articles }, args) => {
      return {
        series: (seriesList ?? [series]).flatMap((entry) => {
          const chapters = articles.filter((a) => a.series === entry.id).sort((a, b) => a.order - b.order);
          return chapters.length ? [{ ...entry, chapters: page(chapters.map(summary), args) }] : [];
        }),
      };
    },
  );

  register(
    server,
    'get_chapter',
    'Read a published chapter by series ID and integer order, starting at 0.',
    { series: slug, order: z.number().int().nonnegative(), ...chunk },
    ({ articles }, args) => {
      const post = articles.find((a) => a.series === args.series && a.order === args.order);
      if (!post) throw new Error('No matching published chapter');
      return article(post, args);
    },
  );
}
