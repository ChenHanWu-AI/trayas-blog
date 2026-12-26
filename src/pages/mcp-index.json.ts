import { searchRows } from '../lib/search-data';
import { getCollection } from 'astro:content';
import { config } from '../../site.config.mjs';
import { COLUMNS, COLUMN_IDS, columnInfo } from '../data/columns';
import { validateCatalog } from '../lib/content-rules.mjs';
import { chapters, SERIES_ID, seriesMeta } from '../data/claude-code-series';
import { definitions, outlines, readerUrl, type Lang } from '../lib/series';
import { projects } from '../lib/solutions';

async function catalog(lang: Lang) {
  const base = config.url + (lang === 'en' ? '/en/' : '/');
  const posts = await getCollection(lang === 'en' ? 'blogEn' : 'blog', (p) => !p.data.draft);
  const { rows } = await searchRows(lang);
  const chunks = new Map(rows.map((row) => [row.url, row.chunks]));
  const articles = posts
    .sort((a, b) => +b.data.date - +a.data.date || a.id.localeCompare(b.id))
    .map((post) => {
      const { id, data, body } = post;
      const path = (lang === 'en' ? '/en/' : '/') + id + '/';
      return {
        spans: chunks.get(path)!.map(({ start, end, path, anchor }) => ({ start, end, path, anchor })),
        id,
        lang,
        url: base + id + '/',
        title: data.title,
        column: data.column,
        summary: data.tldr || data.description || '',
        description: data.description || '',
        tags: data.tags,
        date: data.date,
        updated: data.updated,
        text: body ?? '',
        series: data.series,
        order: data.order,
        related: data.relatedChapters ?? [],
        reader:
          data.series && data.order != null
            ? config.url + readerUrl(lang, data.order, data.series)
            : undefined,
        sources: (data.sources ?? []).map(({ title, url }) => ({ title, url })),
        solutions: data.solutions,
      };
    });
  return {
    articles,
    columns: COLUMNS.map((c) => ({
      id: c.id,
      ...columnInfo(c, lang),
      name: lang === 'zh' ? c.name : c.en,
      url: base + c.id + '/',
    })),
    seriesList: definitions.map((s) => ({
      id: s.id,
      title: s.title[lang],
      url: base + 'series/' + s.id + '/',
    })),
    series: { id: seriesMeta.id, title: seriesMeta.title[lang], url: base + 'series/' + seriesMeta.id + '/' },
    solutions: (await projects(lang))
      .filter((s) => !s.demo)
      .map((s) => ({
        id: s.id,
        title: s.title[lang],
        summary: s.summary[lang],
        url: config.url + s.href,
        industry: s.industry,
        scenario: s.scenario,
        platforms: s.platforms,
      })),
  };
}

export async function GET() {
  const data = { version: 1, zh: await catalog('zh'), en: await catalog('en') };
  validateCatalog(data, {
    origin: config.url,
    outlines,
    series: SERIES_ID,
    orders: chapters.map((c) => c.order),
    columns: COLUMN_IDS,
  });
  return Response.json(data);
}
