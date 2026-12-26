import { getCollection } from 'astro:content';
import { examples, industries, platforms, scenarios, solutions, type Solution } from '../data/solutions';
import type { Lang } from './series';

export const demo = import.meta.env.DEV && process.env.SOLUTIONS_DEMO === '1';
export const directory = (lang: Lang) => (lang === 'en' ? '/en/solutions/' : '/solutions/');
export type Project = Solution & {
  href: string;
  articles: { id: string; title: string; href: string; date: string; modified: string; summary: string }[];
};

const built = new Map<Lang, Promise<Project[]>>();
export function projects(lang: Lang) {
  if (import.meta.env.DEV) return buildProjects(lang);
  if (!built.has(lang)) built.set(lang, buildProjects(lang));
  return built.get(lang)!;
}

async function buildProjects(lang: Lang): Promise<Project[]> {
  const en = lang === 'en';
  const posts = await getCollection(en ? 'blogEn' : 'blog', ({ data }) => !data.draft);
  const catalog = demo
    ? [...solutions, ...examples.filter((x) => !solutions.some((s) => s.id === x.id))]
    : solutions;
  const ids = new Set<string>();
  for (const item of catalog) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(item.id) || ids.has(item.id))
      throw new Error('Invalid or duplicate solution id: ' + item.id);
    ids.add(item.id);
  }
  for (const post of posts) {
    if (new Set(post.data.solutions).size !== post.data.solutions.length)
      throw new Error(post.id + ': 重复的 solutions ID');
    for (const id of post.data.solutions) {
      if (!ids.has(id)) throw new Error(post.id + ': unknown solution ' + id);
    }
  }
  return catalog
    .map((item) => ({
      ...item,
      href: directory(lang) + item.id + '/',
      articles: posts
        .filter((p) => p.data.solutions.includes(item.id))
        .sort((a, b) => a.data.date.valueOf() - b.data.date.valueOf())
        .map((p) => ({
          id: p.id,
          title: p.data.title,
          href: (en ? '/en/' : '/') + p.id + '/',
          date: p.data.date.toISOString().slice(0, 10),
          modified: (p.data.updated ?? p.data.date).toISOString().slice(0, 10),
          summary: p.data.tldr ?? p.data.description ?? '',
        })),
    }))
    .filter((item) => item.demo || item.articles.length);
}

export async function solutionListing(lang: Lang, origin: string) {
  const items = (await projects(lang)).filter((p) => !p.demo);
  return items.length
    ? [
        lang === 'en' ? '## Solutions' : '## 解决方案',
        '',
        ...items.flatMap((p) => [
          `- [${p.title[lang]}](${origin}${p.href}) — ${p.summary[lang]}`,
          ...p.articles.map((a) => `  - [${a.title}](${origin}${a.href})`),
        ]),
        '',
      ]
    : [];
}

export async function solutionSearch(lang: Lang) {
  return (await projects(lang))
    .filter((p) => !p.demo)
    .map((p) => ({
      title: p.title[lang],
      description: p.summary[lang],
      url: p.href,
      lang,
      column: lang === 'en' ? 'Solutions' : '解决方案',
      tags: [
        industries[p.industry][lang],
        scenarios[p.scenario][lang],
        ...p.platforms.map((k) => platforms[k][lang]),
      ],
      body: [...(p.steps ?? []).map((step) => step[lang]), ...p.articles.map((a) => a.title)].join(' '),
    }));
}
