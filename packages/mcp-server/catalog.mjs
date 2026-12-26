import { readFile, stat } from 'node:fs/promises';
import { retrieval } from '../../src/lib/chunks.mjs';
import { splitSections } from '../../src/lib/sections.mjs';
import { articleRow } from '../../src/lib/bm25s.mjs';
import { parseCatalog } from './schema.mjs';

const file = new URL('../../dist/mcp-index.json', import.meta.url);
let cached;

async function revision() {
  const info = await stat(file, { bigint: true });
  if (!info.isFile()) throw Error();
  return [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(':');
}

export async function loadCatalog() {
  try {
    const key = await revision();
    if (cached?.key === key) return cached.data;
    const data = parseCatalog(JSON.parse(await readFile(file, 'utf8')));
    for (const lang of ['zh', 'en']) {
      const sidecar = new URL((lang === 'zh' ? '' : 'en/') + 'search-bm25.json', file);
      let saved;
      try {
        saved = JSON.parse(await readFile(sidecar, 'utf8'));
      } catch {
        /* Optional accelerator */
      }
      const site = data[lang];
      const titles = new Map((site.seriesList ?? [site.series]).map((s) => [s.id, s.title]));
      const index = await retrieval(
        site.articles.map((post) => ({
          url: post.url,
          ...articleRow({ ...post, seriesTitle: titles.get(post.series) }),
          chunks:
            post.spans?.map((span, i) => {
              if (
                span.start >= span.end ||
                span.end > post.text.length ||
                (i && span.start < post.spans[i - 1].end)
              )
                throw Error('Invalid passage range');
              return { ...span, text: post.text.slice(span.start, span.end) };
            }) ?? splitSections(post.text, post.headings),
        })),
        saved,
      );
      Object.defineProperty(site, 'retrieval', { value: index });
    }
    if (key !== (await revision())) throw Error();
    cached = { key, data };
    return data;
  } catch {
    cached = undefined;
    throw new Error('Public catalog unavailable. Run npm run check in the blog root.');
  }
}

export function find(items, id) {
  const item = items.find((entry) => entry.id === id);
  if (!item) throw new Error('No matching published entry');
  return item;
}

export function summary({
  id,
  lang,
  title,
  url,
  summary,
  date,
  updated,
  tags,
  column,
  series,
  order,
  reader,
}) {
  return { id, lang, title, url, summary, date, updated, tags, column, series, order, reader };
}

export function page(items, { offset = 0, limit = 10 }) {
  const end = offset + limit;
  return {
    total: items.length,
    items: items.slice(offset, end),
    nextOffset: end < items.length ? end : null,
  };
}

export function article(post, { offset = 0, length = 8000 }) {
  const chars = Array.from(post.text);
  const end = offset + length;
  return {
    ...summary(post),
    text: chars.slice(offset, end).join(''),
    totalChars: chars.length,
    nextOffset: end < chars.length ? end : null,
  };
}
