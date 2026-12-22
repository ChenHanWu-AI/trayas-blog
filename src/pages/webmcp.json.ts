import { getCollection } from 'astro:content';
import { COLUMNS } from '../content.config';
import { seriesMeta } from '../data/claude-code-series';
import { getSeriesItems, type Lang } from '../lib/series';
import { projects, directory } from '../lib/solutions';

// Only public paths and labels. Never export Markdown, comment keys or drafts.
async function catalog(lang: Lang) {
  const root = lang === 'en' ? '/en/' : '/';
  const posts = await getCollection(lang === 'en' ? 'blogEn' : 'blog', p => !p.data.draft);
  const chapters = (await getSeriesItems(lang)).filter(c => c.status === 'published' && c.href);
  return {
    pages: {
      home: root, posts: root + 'posts/', solutions: directory(lang),
      series: root + 'series/' + seriesMeta.id + '/', tags: root + 'tags/',
      about: root + 'about/', contribute: root + 'contribute/', privacy: root + 'privacy/',
    },
    articles: posts.map(p => root + p.id + '/'),
    columns: COLUMNS.map(c => ({ id: c.id, title: lang === 'en' ? c.en : c.name, url: root + c.id + '/' })),
    series: [{ id: seriesMeta.id, title: seriesMeta.title[lang], url: root + 'series/' + seriesMeta.id + '/',
      chapters: chapters.map(c => ({ title: c.displayTitle, url: c.href, reader: c.readerHref })) }],
    solutions: (await projects(lang)).filter(p => !p.demo).map(p => ({
      id: p.id, title: p.title[lang], summary: p.summary[lang], url: p.href,
      industry: p.industry, scenario: p.scenario, platforms: p.platforms,
    })),
  };
}

export async function GET() {
  return Response.json({ zh: await catalog('zh'), en: await catalog('en') });
}
