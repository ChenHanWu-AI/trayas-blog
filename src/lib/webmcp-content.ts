// Bound the range to rendered Markdown, excluding comments and surrounding widgets.
export function bodyText(article: HTMLElement, id?: string, current = false) {
  const start = article.querySelector('template[data-body-start]');
  const end = article.querySelector('template[data-body-end]');
  if (!start || !end) return { error: 'Article unavailable' };
  const range = document.createRange();
  range.setStartAfter(start);
  range.setEndBefore(end);
  if (id) {
    const heading = document.getElementById(id);
    if (!heading || !range.intersectsNode(heading) || !heading.matches('h2,h3')) {
      return { error: 'Choose a body heading from get_current_article or use get_sources for references' };
    }
    range.setStartBefore(heading);
    const next = Array.from(article.querySelectorAll(heading.matches('h2') ? 'h2' : 'h2,h3')).find(
      (h) => h !== heading && range.intersectsNode(h),
    );
    if (next) range.setEndBefore(next);
  }
  const copy = range.cloneContents();
  const excluded = current ? '[data-echo-original]' : '[data-echo-patch]';
  copy
    .querySelectorAll('script,style,template,button,figcaption,[hidden],iframe,' + excluded)
    .forEach((el) => el.remove());
  if (current) copy.querySelectorAll('div[data-echo-patch]').forEach((el) => el.after('\n'));
  copy.querySelectorAll('p,li,pre,h1,h2,h3,h4,h5,h6,tr,br').forEach((el) => el.after('\n'));
  copy.querySelectorAll('td,th').forEach((el) => el.after('\t'));
  return { text: copy.textContent?.trim() ?? '' };
}

type Item = { id: string; title: string; url: string };
type Directory = {
  pages: Record<string, string>;
  pairedPages: Record<string, string>;
  columns: (Item & { no: string; description: string; count: number })[];
  solutions: Item[];
  series: (Item & {
    total: number;
    plannedChapterCount: number;
    publishedChapterCount: number;
    chapters: { order: number; title: string; url: string; reader?: string }[];
  })[];
  articles: string[];
};

export async function directoryFor(lang: 'zh' | 'en'): Promise<Directory> {
  const response = await fetch('/webmcp.json', { cache: 'no-cache', redirect: 'error' });
  if (!response.ok) throw Error('Directory unavailable');
  const data = await response.json();
  return { ...data[lang], pairedPages: data[lang === 'en' ? 'zh' : 'en'].pages };
}
