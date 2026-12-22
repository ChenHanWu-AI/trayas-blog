// The browser owns tool discovery. No endpoint, credentials or external SDK.
type Args = Record<string, string>;
type Context = { registerTool(tool: object): Promise<void> | void };
type Host = { modelContext?: Context };
type Field = [name: string, values?: string[]];

export function register(search: (query: string) => Promise<unknown>, closeSearch: () => void) {
  const api = (document as Host).modelContext ?? (navigator as Host).modelContext;
  if (!api?.registerTool || window.top !== window) return;

  async function tool(name: string, description: string, run: (value: string) => unknown, field?: Field) {
    const [key, choices] = field ?? [''];
    try {
      await api!.registerTool({
        name, description,
        inputSchema: {
          type: 'object', additionalProperties: false,
          properties: key ? { [key]: { type: 'string', minLength: 1, maxLength: 512, enum: choices } } : {},
          required: key ? [key] : [],
        },
        async execute(args: Args = {}) {
          if (!args || typeof args !== 'object' || Array.isArray(args) ||
              Object.keys(args).length !== (key ? 1 : 0) || (key && !Object.hasOwn(args, key))) {
            return { error: 'Invalid arguments' };
          }
          const value = key ? args[key] : '';
          if (key && (typeof value !== 'string' || !value.trim() || value.length > 512 ||
              (choices && !choices.includes(value)))) return { error: 'Invalid ' + key };
          return await run(value);
        },
      });
    } catch {
      console.warn('WebMCP registration failed', name);
    }
  }

  const article = document.querySelector<HTMLElement>('article.post');
  const lang = document.documentElement.lang === 'en' ? 'en' : 'zh';
  const sections = Array.from(document.querySelectorAll<HTMLAnchorElement>('#toc-list a'))
    .map(link => ({ link, id: decodeURIComponent(link.hash.slice(1)), title: link.textContent?.trim() }));
  // Several headings may share the same final scroll position on short pages.
  let jump: { index: number; y: number } | undefined;
  window.addEventListener('scroll', () => {
    if (jump && scrollY !== jump.y) jump = undefined;
  }, { passive: true });
  function current() {
    if (jump && scrollY === jump.y) return jump.index;
    if (!scrollY || !sections.length) return -1;
    const first = document.getElementById(sections[0].id);
    if (!first || first.getBoundingClientRect().top > 100) return -1;
    return sections.findIndex(s => s.link.getAttribute('aria-current') === 'location');
  }

  // Only follow existing site navigation. Tool arguments never become URLs.
  function visit(link: HTMLAnchorElement | null, fragment?: string) {
    if (!link) return { error: 'Destination unavailable' };
    const url = new URL(link.href);
    if (url.origin !== location.origin || !['https:', 'http:'].includes(url.protocol)) {
      return { error: 'Invalid destination' };
    }
    if (fragment) url.hash = fragment;
    location.assign(url.href);
    return { destination: url.href };
  }

  void tool('open_search', 'Open site search in the current language and show up to 20 results.',
    query => search(query.trim()), ['query']);
  void tool('switch_language', 'Open the paired page, retaining the section when outlines match.', target => {
    if (target === lang) return { destination: location.href };
    const ids = JSON.parse(article?.dataset.altSections ?? '[]');
    return visit(document.querySelector('.lang-toggle a[hreflang]'), ids[current()]);
  }, ['language', ['zh', 'en']]);

  if (!article) return;
  void tool('get_current_article', 'Read article metadata and section IDs for jump_to_section.', () => ({
    title: article.querySelector('h1')?.textContent, lang, path: location.pathname,
    description: document.querySelector<HTMLMetaElement>('meta[name=description]')?.content,
    sections: sections.map(({ id, title }) => ({ id, title })),
  }));
  void tool('get_reading_context', 'Read the visible section and page scroll percentage.', () => {
    const active = sections[current()];
    const range = document.documentElement.scrollHeight - innerHeight;
    return { section: active?.id ?? null, title: active?.title ?? null,
      percent: range > 0 ? Math.round(100 * Math.min(1, Math.max(0, scrollY / range))) : 100 };
  });
  void tool('jump_to_section', 'Scroll to a section ID listed by get_current_article.', id => {
    const section = sections.find(s => s.id === id);
    const heading = document.getElementById(id);
    if (!section || !heading || !article.contains(heading)) return { error: 'Unknown section' };
    closeSearch();
    document.querySelector<HTMLDialogElement>('dialog.reader-dialog[open]')?.close();
    location.hash = section.link.hash;
    heading.scrollIntoView({ behavior: 'instant' });
    jump = { index: sections.indexOf(section), y: scrollY };
    return { section: id };
  }, ['id']);
  if (article.querySelector('.series-nav')) {
    void tool('navigate_chapter', 'Open the previous or next published chapter in this reading mode.',
      direction => visit(article.querySelector('.series-nav a.sn-link.' + direction)), ['direction', ['prev', 'next']]);
  }
}
