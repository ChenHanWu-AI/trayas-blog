import { splitSections } from './sections.mjs';
import { saveChunks } from './chunks.mjs';
import { getCollection, render } from 'astro:content';
import { COLUMNS } from '../content.config';
import { getSeries } from './series';
import { solutionSearch } from './solutions';
import { articleRow, serialize } from './bm25s.mjs';

type Language = 'zh' | 'en';
const built = new Map<Language, ReturnType<typeof buildRows>>();
export function searchRows(lang: Language) {
  if (import.meta.env.DEV) return buildRows(lang);
  if (!built.has(lang)) built.set(lang, buildRows(lang));
  return built.get(lang)!;
}

async function buildRows(lang: Language) {
  const en = lang === 'en';
  const posts = await getCollection(en ? 'blogEn' : 'blog', ({ data }) => !data.draft);
  const rows = await Promise.all(
    posts
      .sort((a, b) => +b.data.date - +a.data.date || a.id.localeCompare(b.id))
      .map(async (post) => {
        const { data, id, body } = post;
        const { headings } = await render(post);
        const col = COLUMNS.find((c) => c.id === data.column);
        return {
          chunks: splitSections(body ?? '', headings),
          ...articleRow({
            seriesTitle: data.series ? getSeries(data.series).title[lang] : undefined,
            title: data.title,
            tags: data.tags,
            summary: data.tldr,
            description: data.description,
            text: body ?? '',
          }),
          url: (en ? '/en/' : '/') + id + '/',
          commentKey: data.commentKey ?? '/' + id + '/',
          column: en ? (col?.en ?? '') : col?.no + ' ' + col?.name,
          lang,
        };
      }),
  );
  return { rows, projects: await solutionSearch(lang) };
}

export async function sparseIndex(lang: 'zh' | 'en') {
  const { rows, projects } = await searchRows(lang);
  return {
    chunks: await saveChunks(rows),
    articles: await serialize(rows),
    solutions: await serialize(projects),
  };
}
