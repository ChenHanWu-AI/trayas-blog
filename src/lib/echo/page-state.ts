import { headingId } from '../reading-position';
import { directoryFor } from '../webmcp-content';
import { article, lang, tr } from './page';
import type { ToolName } from './run-facts';
import type { Tool } from './tools';

// Facts read from the rendered page. The model cannot supply or change them.
export function pageState(registry: Map<ToolName, Tool>) {
  let directory: ReturnType<typeof directoryFor> | undefined;
  const catalog = () =>
    (directory ??= directoryFor(lang).catch((e) => {
      directory = undefined;
      throw e;
    }));
  const metadata = JSON.parse(article?.getAttribute('data-reading') ?? '{}');
  // Only expose links actually rendered in main, in document order.
  const listedPosts = async () => {
    const published = new Set((await catalog()).articles);
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('main a[href]')).filter(
      (a) => a.origin === location.origin && published.has(a.pathname) && a.getClientRects().length,
    );
    return Array.from(new Set(links.map((a) => a.pathname))).slice(0, 10);
  };
  const current = async () => {
    const reading = await registry.get('get_reading_context')?.execute({});
    const data = await catalog();
    const path = location.pathname;
    const key =
      path === data.pages.series ? 'series' : path === data.pages.solutions ? 'solutions' : undefined;
    const directory = key && {
      kind: key,
      count: data[key].length,
      items: data[key].slice(0, 10).map((item) => {
        const { id, title, url } = item;
        return 'publishedChapterCount' in item && 'plannedChapterCount' in item
          ? {
              id,
              title,
              url,
              plannedChapterCount: item.plannedChapterCount,
              publishedChapterCount: item.publishedChapterCount,
            }
          : { id, title, url };
      }),
    };
    return {
      path,
      lang,
      title: document.title,
      ...metadata,
      directory,
      pairedPages: { lang: lang === 'en' ? 'zh' : 'en', paths: data.pairedPages },
      listedArticles: !article && !key ? await listedPosts() : undefined,
      introduction: !article
        ? document.querySelector('main .page-head .tagline')?.textContent?.trim().slice(0, 500)
        : undefined,
      outline: article
        ? Array.from(document.querySelectorAll('#toc-list a'))
            .slice(0, 24)
            .map((a) => a.textContent?.trim().slice(0, 100))
        : undefined,
      section: reading?.section,
      sectionTitle: reading?.title,
      percent: reading?.percent,
    };
  };
  async function verifyLanding(href: string, signal: AbortSignal) {
    const id = headingId(new URL(href).hash);
    if (id && document.readyState !== 'complete') {
      await new Promise<void>((resolve) => window.addEventListener('load', () => resolve(), { once: true }));
    }
    if (id) await document.fonts.ready;
    // A new document can start smooth fragment scrolling after scripts have initialized.
    const deadline = performance.now() + 2500;
    while (location.href === href) {
      signal.throwIfAborted();
      if (!id) return;
      const heading = document.getElementById(id);
      if (!heading) break;
      const top = heading.getBoundingClientRect().top;
      const margin = parseFloat(getComputedStyle(heading).scrollMarginTop) || 0;
      const bottom = Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight;
      if (
        (Math.abs(top - margin) <= 2 || (bottom && top >= margin - 2 && top < innerHeight)) &&
        (await current()).section === id
      )
        return;
      if (performance.now() >= deadline) break;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    throw Error(tr('未到达预期阅读位置，已停止。', 'Reading position changed. Stopped.'));
  }

  return { catalog, current, verifyLanding };
}
