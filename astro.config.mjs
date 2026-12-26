import { config } from './site.config.mjs';
import fs from 'node:fs';
import { buildRecord } from './scripts/build_record.mjs';
import { parse } from 'parse5';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

const site = config.url;

// 只读取构建产物的 head，避免正文的语言切换链接覆盖 hreflang。
export function pageMetadata(html) {
  const document = parse(html.split('</head>', 1)[0] + '</head>');
  const root = document.childNodes.find((node) => node.tagName === 'html');
  const head = root.childNodes.find((node) => node.tagName === 'head');
  const meta = { links: [] };
  for (const node of head.childNodes) {
    const attrs = Object.fromEntries((node.attrs ?? []).map((a) => [a.name, a.value]));
    if (node.tagName === 'link' && attrs.rel === 'canonical') meta.canonical = attrs.href;
    if (node.tagName === 'script' && attrs.type === 'application/ld+json') {
      const graph = JSON.parse(node.childNodes[0].value)['@graph'] ?? [];
      const collection = graph.find((entry) => entry['@type'] === 'CollectionPage');
      if (collection?.dateModified) meta.lastmod = new Date(collection.dateModified).toISOString();
    }
    if (node.tagName === 'meta') {
      if (attrs.name === 'robots' && /\bnoindex\b/i.test(attrs.content)) meta.noindex = true;
      if (attrs.property === 'article:modified_time') meta.lastmod = new Date(attrs.content).toISOString();
    }
    if (
      node.tagName === 'link' &&
      attrs.rel === 'alternate' &&
      attrs.hreflang &&
      attrs.hreflang !== 'x-default'
    ) {
      meta.links.push({ lang: attrs.hreflang, url: attrs.href });
    }
  }
  return meta;
}

const pages = new Map();

export function sitemapEntry(item, metadata) {
  const page = metadata.get(item.url);
  if (!page) throw new Error('Missing sitemap metadata for ' + item.url);
  if (page.noindex || (page.canonical && new URL(page.canonical).href !== new URL(item.url).href))
    return undefined;
  if (page.lastmod) item.lastmod = page.lastmod;
  const links = page.links.filter(({ url }) => {
    const target = metadata.get(url);
    return target && !target.noindex && target.links.some((link) => link.url === item.url);
  });
  if (links.length > 1) item.links = links;
  return item;
}

export default defineConfig({
  site,
  integrations: [
    {
      name: 'read-index-metadata',
      hooks: {
        'astro:build:done': ({ dir, pages: built }) => {
          pages.clear();
          for (const { pathname } of built) {
            const route = pathname.replace(/^\//, '');
            if (/^(404|500)\/?$/.test(route)) continue;
            const file = new URL(route + 'index.html', dir);
            const key = new URL('/' + route, site).href;
            pages.set(key, pageMetadata(fs.readFileSync(file, 'utf8')));
          }
        },
      },
    },
    sitemap({
      serialize: (item) => sitemapEntry(item, pages),
    }),
    buildRecord(),
  ],
  build: { inlineStylesheets: 'auto' },
  markdown: { smartypants: false, shikiConfig: { theme: 'github-dark', wrap: true } },
});
