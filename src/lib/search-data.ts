import { getCollection } from 'astro:content';
import { COLUMNS } from '../content.config';
import { solutionSearch } from './solutions';
import { articleRow, serialize } from './bm25s.mjs';

export async function searchRows(lang: 'zh' | 'en') {
  const en = lang === 'en';
  const posts = await getCollection(en ? 'blogEn' : 'blog', ({ data }) => !data.draft);
  const rows = posts.sort((a,b) => +b.data.date - +a.data.date || a.id.localeCompare(b.id))
    .map(({ data, id, body }) => {
      const col = COLUMNS.find(c => c.id === data.column);
      return {
        ...articleRow({ title: data.title, tags: data.tags, summary: data.tldr, description: data.description, text: body ?? '' }),
        url: (en ? '/en/' : '/') + id + '/',
        commentKey: data.commentKey ?? '/' + id + '/',
        column: en ? col?.en ?? '' : col?.no + ' ' + col?.name,
        lang,
      };
    });
  return { rows, projects: await solutionSearch(lang) };
}

export async function sparseIndex(lang: 'zh' | 'en') {
  const { rows, projects } = await searchRows(lang);
  return { articles: await serialize(rows), solutions: await serialize(projects) };
}
