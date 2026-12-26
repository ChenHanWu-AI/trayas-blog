import { getCollection } from 'astro:content';
import { COLUMNS, columnInfo } from '../data/columns';

import { seriesCatalog, type Lang } from '../lib/series';
import { projects, directory } from '../lib/solutions';

// Only public paths and labels. Never export Markdown, comment keys or drafts.
async function catalog(lang: Lang) {
  const root = lang === 'en' ? '/en/' : '/';
  const posts = await getCollection(lang === 'en' ? 'blogEn' : 'blog', (p) => !p.data.draft);

  return {
    pages: {
      home: root,
      posts: root + 'posts/',
      solutions: directory(lang),
      series: root + 'series/',
      tags: root + 'tags/',
      about: root + 'about/',
      contribute: root + 'contribute/',
      privacy: root + 'privacy/',
    },
    articles: posts.map((p) => root + p.id + '/'),
    columns: COLUMNS.map((c) => ({
      id: c.id,
      ...columnInfo(c, lang),
      count: posts.filter((p) => p.data.column === c.id).length,
      title: lang === 'en' ? c.en : c.name,
      url: root + c.id + '/',
    })),
    series: (await seriesCatalog(lang)).map((s) => ({
      id: s.id,
      title: s.title,
      url: s.href,
      total: s.total,
      plannedChapterCount: s.total,
      publishedChapterCount: s.published.length,
      chapters: s.published.map((c) => ({
        order: c.order,
        title: c.displayTitle,
        url: c.href,
        reader: c.readerHref,
      })),
    })),
    solutions: (await projects(lang))
      .filter((p) => !p.demo)
      .map((p) => ({
        id: p.id,
        title: p.title[lang],
        summary: p.summary[lang],
        url: p.href,
        industry: p.industry,
        scenario: p.scenario,
        platforms: p.platforms,
      })),
  };
}

export async function GET() {
  return Response.json({ zh: await catalog('zh'), en: await catalog('en') });
}
