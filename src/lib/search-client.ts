import { normalize, prepare, rank, tokenize, plainText } from './bm25s.mjs';

import { retrieval, searchBoth, unpackRows } from './chunks.mjs';
export type Item = {
  title: string;
  description: string;
  url: string;
  column: string;
  tags: string[];
  body?: string;
  section?: string;
  weak?: boolean;
  sections?: { title: string; url: string; weak: boolean }[];
};

export async function loadSearch(en: boolean) {
  const root = en ? '/en/' : '/';
  const read = async (name: string) => {
    const response = await fetch(root + name, { cache: 'no-cache' });
    if (!response.ok) throw Error(String(response.status));
    return response.json();
  };
  const [rows, saved] = await Promise.all([
    read('search-index.json') as Promise<Item[]>,
    read('search-bm25.json').catch(() => null),
  ]);
  const isProject = (row: Item) => row.url.startsWith(root + 'solutions/');
  const indices = await Promise.all([
    retrieval(unpackRows(rows.filter((row) => !isProject(row))), saved),
    prepare(rows.filter(isProject), saved?.solutions),
  ]);
  const [posts, projects] = indices;
  return (query: string) => [
    ...searchBoth(posts, query).map(({ id, chunk, fragment, fusion, weak, sections }) => {
      const row = posts.rows[id] as Item;
      const it =
        fragment && chunk
          ? { ...row, url: row.url + fragment, section: chunk.path, body: plainText(chunk.text) }
          : row;
      const links = sections.map(({ anchor, path, weak }) => ({
        title: path,
        url: row.url + '#' + encodeURIComponent(anchor),
        weak,
      }));
      return { it: { ...it, weak, sections: links } as Item, score: fusion };
    }),
    ...rank(projects, query).map(({ id, score }) => ({ it: projects.rows[id] as Item, score })),
  ];
}

// Use exact spans first so punctuation, mixed case and technical identifiers survive.
export function matches(text: string, query: string, firstOnly = false) {
  const phrase = normalize(query.trim());
  if (!phrase) return [];
  const value = normalize(text);
  const parts = value.includes(phrase) ? [phrase] : [...new Set(tokenize(phrase))];
  const hits: [number, number][] = [];
  for (const term of parts) {
    let pos = 0;
    while ((pos = value.indexOf(term, pos)) >= 0) {
      hits.push([pos, pos + term.length]);
      if (firstOnly) break;
      pos += term.length;
    }
  }
  hits.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const spans = firstOnly ? hits.slice(0, 1) : hits;
  if (!spans.length || value.length === text.length) return spans;
  // Compatibility forms such as ligatures can expand. Map normalized UTF-16
  // offsets back to graphemes so marks never cut an adjacent character.
  const offsets: number[] = [];
  if (typeof Intl.Segmenter !== 'function') return [];
  for (const segment of new Intl.Segmenter('en').segment(text)) {
    for (let i = 0; i < normalize(segment.segment).length; i++) offsets.push(segment.index);
  }
  offsets.push(text.length);
  return spans.map(([a, b]): [number, number] => {
    while (b < offsets.length - 1 && offsets[b] === offsets[b - 1]) b++;
    return [offsets[a], offsets[b]];
  });
}

export function renderMatch(parent: HTMLElement, className: string, text: string, query: string) {
  const span = document.createElement('span');
  span.className = className;
  let start = 0;
  for (const [from, to] of matches(text, query)) {
    if (from < start) continue;
    span.append(text.slice(start, from));
    const mark = document.createElement('mark');
    mark.textContent = text.slice(from, to);
    span.append(mark);
    start = to;
  }
  span.append(text.slice(start));
  parent.append(span);
}
