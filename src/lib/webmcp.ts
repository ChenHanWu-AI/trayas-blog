import { bodyText, directoryFor } from './webmcp-content';
import { readingSection, resetLanding } from './reading-position';

// The browser owns tool discovery. No endpoint, credentials or external SDK.
type Args = Record<string, string>;
type Context = { registerTool(tool: object): Promise<void> | void };
type Host = { modelContext?: Context };
type Field = [name: string, values?: string[], optional?: boolean];

export function register(search: (query: string) => Promise<unknown>, closeSearch: () => void) {
  const api = (document as Host).modelContext ?? (navigator as Host).modelContext;
  if (!api?.registerTool || window.top !== window) return;
  provideTools(search, closeSearch, api, (url) => location.assign(url));
}

// Echo captures a destination first so it can resume after a document change.
export function provideTools(
  search: (query: string) => Promise<unknown>,
  closeSearch: () => void,
  api: Context,
  navigate: (url: string) => void,
) {
  async function tool(name: string, description: string, run: (value: string) => unknown, field?: Field) {
    const maxLength = name === 'open_article' ? 8192 : 512;
    const [key, choices, optional] = field ?? [''];
    try {
      await api.registerTool({
        name,
        description,
        inputSchema: {
          type: 'object',
          additionalProperties: false,
          properties: key ? { [key]: { type: 'string', minLength: 1, maxLength, enum: choices } } : {},
          required: key && !optional ? [key] : [],
        },
        async execute(args: Args = {}) {
          if (
            optional &&
            args &&
            typeof args === 'object' &&
            !Array.isArray(args) &&
            !Object.keys(args).length
          ) {
            return await run('');
          }
          if (
            !args ||
            typeof args !== 'object' ||
            Array.isArray(args) ||
            Object.keys(args).length !== (key ? 1 : 0) ||
            (key && !Object.hasOwn(args, key))
          ) {
            return { error: 'Invalid arguments' };
          }
          const value = key ? args[key] : '';
          if (
            key &&
            (typeof value !== 'string' ||
              !value.trim() ||
              value.length > maxLength ||
              (choices && !choices.includes(value)))
          )
            return { error: 'Invalid ' + key };
          try {
            return await run(value);
          } catch {
            return { error: 'Tool unavailable. Reload the page and try again.' };
          }
        },
      });
    } catch {
      console.warn('WebMCP registration failed', name);
    }
  }

  const article = document.querySelector<HTMLElement>('article.post');
  const lang = document.documentElement.lang === 'en' ? 'en' : 'zh';
  const sections = Array.from(document.querySelectorAll<HTMLAnchorElement>('#toc-list a')).map((link) => ({
    link,
    id: decodeURIComponent(link.hash.slice(1)),
    title: link.textContent?.trim(),
  }));
  const links = sections.map((section) => section.link);
  function current() {
    const active = readingSection(links);
    return active ? links.indexOf(active) : -1;
  }

  // Only follow existing site navigation. Tool arguments never become URLs.
  function visit(link: HTMLAnchorElement | null, fragment?: string) {
    if (!link) return { error: 'Destination unavailable' };
    const url = new URL(link.href);
    if (url.origin !== location.origin || !['https:', 'http:'].includes(url.protocol)) {
      return { error: 'Invalid destination' };
    }
    if (fragment) url.hash = fragment;
    navigate(url.href);
    return { destination: url.href };
  }

  void tool(
    'open_search',
    'Open site search in the current language and show up to 20 results.',
    (query) => search(query.trim()),
    ['query'],
  );
  void tool(
    'switch_language',
    'Open the paired page, retaining the section when outlines match.',
    (target) => {
      if (target === lang) return { destination: location.href };
      const ids = JSON.parse(article?.dataset.altSections ?? '[]');
      return visit(document.querySelector('.lang-toggle a[hreflang]'), ids[current()]);
    },
    ['language', ['zh', 'en']],
  );

  const pages = ['home', 'posts', 'solutions', 'series', 'tags', 'about', 'contribute', 'privacy'];
  function openPath(path?: string) {
    const prefix = lang === 'en' ? '/en/' : '/';
    if (!path || !path.startsWith(prefix) || !/^\/(?:[a-z0-9_-]+\/)*$/.test(path)) {
      return { error: 'Unknown public destination' };
    }
    const link = document.createElement('a');
    link.href = path;
    return visit(link);
  }
  void tool(
    'navigate_page',
    'Open home, posts, solutions (解决方案), series, tags, about, contribute, privacy, or a local URL returned by a directory tool.',
    async (page) => {
      const data = await directoryFor(lang);
      if (pages.includes(page)) return openPath(data.pages[page]);
      const items = [...data.columns.filter((c) => c.count > 0), ...data.series, ...data.solutions];
      const chapters = data.series.flatMap((item) => item.chapters);
      const allowed = [...items.map((item) => item.url), ...chapters.flatMap((c) => [c.url, c.reader])];
      return openPath(allowed.find((path) => path === page));
    },
    ['page'],
  );
  void tool(
    'open_article',
    'Open a published article using the exact local url from open_search or list_series.',
    async (url) => {
      const data = await directoryFor(lang);
      const result = Array.from(document.querySelectorAll<HTMLAnchorElement>('#search-results a')).find(
        (a) =>
          a.getAttribute('href') === url &&
          a.hash &&
          data.articles.includes(a.pathname) &&
          !a.search &&
          url.startsWith(a.pathname + '#'),
      );
      if (result) {
        closeSearch();
        return visit(result);
      }
      return openPath(data.articles.find((path) => path === url));
    },
    ['url'],
  );
  for (const key of ['solutions', 'series', 'columns'] as const) {
    void tool(
      'list_' + key,
      'List available ' + key + ' and local URLs in the current language.',
      async () => {
        const items = (await directoryFor(lang))[key];
        return { total: items.length, items };
      },
    );
  }

  if (!article) return;
  void tool(
    'get_article_content',
    'Read the current article body as plain text, without comments or navigation.',
    () => bodyText(article),
  );
  void tool(
    'get_section_content',
    'Read a body section by id from get_current_article. Omit id for the active section.',
    (id) => {
      const selected = id || sections[current()]?.id;
      if (!selected || !sections.some((s) => s.id === selected))
        return { error: 'Select a body section first' };
      return { id: selected, ...bodyText(article, selected) };
    },
    ['id', undefined, true],
  );
  void tool(
    'get_sources',
    'List editorial references for this article without opening external links.',
    () => {
      const sources = Array.from(
        article.querySelectorAll<HTMLAnchorElement>('[data-article-sources] ol a[href]'),
      )
        .filter((a) => ['https:', 'http:'].includes(a.protocol))
        .map((a) => ({ title: a.textContent?.trim(), url: a.href }));
      return { total: sources.length, sources };
    },
  );
  void tool('get_current_article', 'Read article metadata and section IDs for jump_to_section.', () => ({
    title: article.querySelector('h1')?.textContent,
    lang,
    path: location.pathname,
    description: document.querySelector<HTMLMetaElement>('meta[name=description]')?.content,
    sections: sections.map(({ id, title }) => ({ id, title })),
  }));
  void tool('get_reading_context', 'Read the visible section and page scroll percentage.', () => {
    const active = sections[current()];
    const range = document.documentElement.scrollHeight - innerHeight;
    return {
      section: active?.id ?? null,
      title: active?.title ?? null,
      percent: range > 0 ? Math.round(100 * Math.min(1, Math.max(0, scrollY / range))) : 100,
    };
  });
  void tool(
    'jump_to_section',
    'Scroll to a section ID listed by get_current_article.',
    (id) => {
      const section = sections.find((s) => s.id === id);
      const heading = document.getElementById(id);
      if (!section || !heading || !article.contains(heading)) return { error: 'Unknown section' };
      closeSearch();
      document.querySelector<HTMLDialogElement>('dialog.reader-dialog[open]')?.close();
      location.hash = section.link.hash;
      heading.scrollIntoView({ behavior: 'instant' });
      resetLanding();
      return { section: id };
    },
    ['id'],
  );
  if (article.querySelector('.series-nav')) {
    void tool(
      'navigate_chapter',
      'Open the previous or next published chapter in this reading mode.',
      (direction) => visit(article.querySelector('.series-nav a.sn-link.' + direction)),
      ['direction', ['prev', 'next']],
    );
  }
}
