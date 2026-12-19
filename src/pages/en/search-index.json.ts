import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { solutionSearch } from '../../lib/solutions';
import { COLUMNS } from '../../content.config';

function plain(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*`_~|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}


export const GET: APIRoute = async () => {
  const posts = (await getCollection('blogEn', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );
  const items = posts.map((p) => {
    const col = COLUMNS.find((c) => c.id === p.data.column);
    return {
      title: p.data.title,
      description: p.data.description ?? '',
      url: `/en/${p.id}/`,
      commentKey: p.data.commentKey ?? `/${p.id}/`,
      column: col?.en ?? '',
      tags: p.data.tags,
      lang: 'en',
      body: plain(p.body ?? '').slice(0, 20000),
    };
  });
  return new Response(JSON.stringify([...items, ...await solutionSearch('en')]), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
