import { getCollection, getEntry, render } from 'astro:content';
import {
  chapters,
  modules,
  seriesMeta,
  seriesStatusLabel,
  type SeriesChapter,
  type SeriesModule,
} from '../data/claude-code-series';

import { seriesDefinitions, chapterOrders } from './series-defs.mjs';
type SeriesDefinition = Omit<typeof seriesMeta, 'poster'> & {
  poster?: string;
  chapters: SeriesChapter[];
  modules: SeriesModule[];
};

export const definitions: SeriesDefinition[] = seriesDefinitions({ ...seriesMeta, chapters, modules });
export const outlines = chapterOrders(definitions);
export function getSeries(id: string = seriesMeta.id) {
  const item = definitions.find((s) => s.id === id);
  if (!item) throw new Error('Unknown series ' + id);
  return item;
}

// Pair translated anchors only when both outlines have the same H2/H3 structure.
export async function alternateSections(
  lang: 'zh' | 'en',
  id: string,
  toc: { depth: number }[],
  references: boolean,
) {
  const target = lang === 'zh' ? await getEntry('blogEn', id) : await getEntry('blog', id);
  if (!target || target.data.draft) return [];
  const { headings } = await render(target);
  const sections = headings.filter((h) => h.depth === 2 || h.depth === 3);
  if (toc.length !== sections.length || toc.some((h, i) => h.depth !== sections[i].depth)) return [];
  const ids = sections.map((h) => h.slug);
  if (references && target.data.sources?.length) ids.push(referenceAnchor(headings));
  return ids;
}

export type Lang = 'zh' | 'en';

export type SeriesItem = SeriesChapter & {
  /** 当前语言下的标题：有文章用文章标题，否则用骨架占位 */
  seriesId: string;
  displayTitle: string;
  href?: string;
  readerHref?: string;
  status: 'published' | 'external' | 'building';
};

const collections = { zh: 'blog', en: 'blogEn' } as const;

export function readerUrl(lang: Lang, order: number, id: string = seriesMeta.id) {
  return `${lang === 'en' ? '/en' : ''}/series/${id}/${String(order).padStart(2, '0')}/`;
}

export function referenceAnchor(headings: { slug: string }[]) {
  const ids = new Set(headings.map((heading) => heading.slug));
  let id = 'article-references';
  for (let i = 2; ids.has(id); i++) id = 'article-references-' + i;
  return id;
}

export async function readerPaths<L extends Lang>(lang: L) {
  const posts = await getCollection(
    collections[lang],
    ({ data }) => !data.draft && !!data.series && typeof data.order === 'number',
  );
  return posts.map((entry) => ({
    params: { series: entry.data.series, chapter: String(entry.data.order).padStart(2, '0') },
    props: { entry, reader: true },
  }));
}

/**
 * 按语言合并「骨架」与「真实文章」。
 * 匹配键是 series + order —— 发布文章只需要写 frontmatter，无需回骨架登记。
 */
export async function getSeriesItems(lang: Lang, id: string = seriesMeta.id): Promise<SeriesItem[]> {
  return (await seriesCatalog(lang)).find((s) => s.id === id)?.items ?? [];
}

const cache = new Map<Lang, ReturnType<typeof buildCatalog>>();
export function seriesCatalog(lang: Lang) {
  if (import.meta.env.DEV) return buildCatalog(lang);
  if (!cache.has(lang)) cache.set(lang, buildCatalog(lang));
  return cache.get(lang)!;
}

async function buildCatalog(lang: Lang) {
  const posts = await getCollection(collections[lang], ({ data }) => !data.draft && !!data.series);
  return definitions.map((def) => {
    const items = seriesItems(
      lang,
      def.id,
      def.chapters,
      posts.filter((p) => p.data.series === def.id),
    );
    return {
      id: def.id,
      title: def.title[lang],
      description: def.lead[lang],
      href: (lang === 'en' ? '/en' : '') + '/series/' + def.id + '/',
      items,
      published: items.filter((c) => c.status === 'published'),
      total: items.length,
    };
  });
}

function seriesItems(
  lang: Lang,
  id: string,
  outline: SeriesChapter[],
  posts: { id: string; data: { order?: number; title: string } }[],
): SeriesItem[] {
  const byOrder = new Map(
    posts.filter((p) => typeof p.data.order === 'number').map((p) => [p.data.order as number, p]),
  );

  return outline
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((chapter) => {
      const post = byOrder.get(chapter.order);
      const seriesId = id;
      if (post) {
        return {
          ...chapter,
          seriesId,
          displayTitle: post.data.title,
          href: lang === 'en' ? `/en/${post.id}/` : `/${post.id}/`,
          readerHref: readerUrl(lang, chapter.order, id),
          status: 'published' as const,
        };
      }
      const external = chapter.external?.[lang];
      if (external) {
        return {
          ...chapter,
          seriesId,
          displayTitle: chapter.title[lang],
          href: external,
          status: 'external' as const,
        };
      }
      return {
        ...chapter,
        seriesId,
        displayTitle: chapter.title[lang],
        status: 'building' as const,
      };
    });
}

/** 某个模块下的章节 */
export function moduleChapters(items: SeriesItem[], moduleId: string): SeriesItem[] {
  return items.filter((item) => item.module === moduleId);
}

export { modules, seriesMeta, seriesStatusLabel };

export async function seriesListing(lang: Lang, origin: string): Promise<string[]> {
  const en = lang === 'en';
  return [
    en ? '## Series' : '## 系列',
    '',
    ...(await seriesCatalog(lang)).flatMap((s) => [
      '- [' +
        s.title +
        '](' +
        origin +
        s.href +
        ') — ' +
        s.published.length +
        '/' +
        s.total +
        (en ? ' published' : ' 章已发布'),
      ...s.published.map((item) => '  - [' + item.displayTitle + '](' + origin + item.href + ')'),
      '',
    ]),
  ];
}
