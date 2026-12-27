import { plainText, tokenize, rank, prepare, normalize, serialize } from './bm25s.mjs';

// Omit exact copies only. Markdown that differs from the display text stays inline.
export function packRow(row) {
  let offset = 0;
  const chunks = row.chunks.map((chunk) => {
    const from = row.body.indexOf(chunk.text, offset);
    if (from < 0) return chunk;
    offset = from + chunk.text.length;
    return { path: chunk.path, anchor: chunk.anchor, from, to: offset };
  });
  return { ...row, chunks };
}

export function unpackRows(rows) {
  return rows.map((row) =>
    !row.chunks
      ? row
      : {
          ...row,
          chunks: row.chunks.map((c) => {
            if (typeof c.text === 'string') return c;
            if (
              !Number.isInteger(c.from) ||
              !Number.isInteger(c.to) ||
              c.from < 0 ||
              c.from >= c.to ||
              c.to > row.body.length
            )
              throw Error('Invalid search passage');
            return { ...c, text: row.body.slice(c.from, c.to) };
          }),
        },
  );
}

export function units(rows) {
  return rows.flatMap(({ chunks = [] }, parent) =>
    chunks.map(({ path, text }, part) => ({
      parent,
      part,
      title: path,
      tags: [],
      description: '',
      body: plainText(text),
    })),
  );
}
export const saveChunks = (rows) => serialize(units(rows));
export async function retrieval(rows, saved) {
  const [articles, chunks] = await Promise.all([
    prepare(rows, saved?.articles),
    prepare(units(rows), saved?.chunks),
  ]);
  return { ...articles, chunks };
}
// Question mode is deliberately separate from literal keyword matching.
const stop = new Set(
  (
    'a an the do does did how what why when where who which is are was were i to in of on and for with can you it this that my ' +
    'should could would will has have use using get we me by from at be as if these between ' +
    '在 的 和 有 什么 怎样 怎么 为什么 如何 是 吗 了 谁 会 还 要 该 哪些 哪个 能 可以 需要 一个 里 上 中 把 到 让 用 使用 进行 给 通过 去'
  ).split(' '),
);
const interrogative =
  /^(?:how|why|what|when|where|who|which|can|does|do|is|are|should|could|would|will|did|has|have)\s|如何|怎么|为什么|怎样|什么|哪些|哪个|是否|[吗呢]$/u;

function passages(index, query, accept) {
  const text = normalize(query.trim());
  if (!text.endsWith('?') && !interrogative.test(text)) return rank(index, query, Infinity, accept);
  const stem = text.replace(/\?$/, '').trim();
  // Exclude operators and symbols from fuzzy matching. Strip only the question mark.
  const unparsed = stem.replace(/[a-z][a-z0-9]*(?:\+\+|#)/gu, '');
  if (!stem || /[^\p{L}\p{N}\s.,，'’_-]/u.test(unparsed)) return rank(index, stem || query, Infinity, accept);
  const tokens = [...new Set(tokenize(stem))];
  const terms = tokens.filter((term) => !stop.has(term));
  if (tokens.length < 2 || !terms.length) return rank(index, stem, Infinity, accept);
  const hits = new Map();
  for (const term of terms) {
    if (!Object.hasOwn(index.columns, term)) continue;
    const list = index.columns[term];
    for (let i = 0; i < list.length; i += 2) {
      const id = list[i];
      if (!accept(id)) continue;
      const hit = hits.get(id) ?? { id, score: 0, matched: 0 };
      hit.score += list[i + 1];
      hit.matched++;
      hits.set(id, hit);
    }
  }
  const minimum = Math.min(terms.length, Math.max(2, Math.ceil(terms.length * 0.35)));
  return [...hits.values()]
    .filter((hit) => hit.matched >= minimum)
    .map((hit) => ({ ...hit, weak: hit.matched * 2 < terms.length }))
    .sort((a, b) => Number(a.weak) - Number(b.weak) || b.score - a.score || a.id - b.id);
}

export function chunkHits(index, query, accept = () => true) {
  const { chunks } = index;
  return passages(chunks, query, (i) => accept(chunks.rows[i].parent)).map((hit) => {
    const { parent, part } = chunks.rows[hit.id];
    return { id: parent, part, score: hit.score, weak: !!hit.weak };
  });
}

// Markdown start/end and display-text from/to are different coordinate systems.
/** @typedef {Pick<import('./sections.mjs').Passage, 'path' | 'anchor' | 'text'>} SearchPassage */

// Reciprocal rank fusion, one vote per article per list.
export function searchBoth(index, query, accept = () => true) {
  /**
   * @type {Map<number, {
   *   id: number, score: number, fusion: number, weak: boolean,
   *   chunk?: SearchPassage, fragment?: string,
   *   sections: {anchor: string, path: string, weak: boolean}[]
   * }>}
   */
  const byId = new Map();
  passages(index, query, accept).forEach(({ id, score, weak }, i) =>
    byId.set(id, { id, score, weak: !!weak, sections: [], fusion: 1 / (61 + i) }),
  );
  let pos = 0;
  const words = normalize(query.trim()).split(/\s+/);
  for (const hit of chunkHits(index, query, accept)) {
    const row = index.rows[hit.id];
    const item = byId.get(hit.id) ?? {
      id: hit.id,
      score: hit.score,
      weak: hit.weak,
      sections: [],
      fusion: 0,
    };
    const chunk = row.chunks[hit.part];
    if (!item.chunk) {
      item.chunk = chunk;
      item.fusion += 1 / (61 + pos++);
      const labels = normalize([row.title, ...row.tags].join(' '));
      if (chunk.anchor && !words.every((word) => labels.includes(word))) {
        item.fragment = '#' + encodeURIComponent(chunk.anchor);
        item.weak = hit.weak;
      }
      byId.set(hit.id, item);
    }
    if (chunk.anchor && item.sections.length < 3 && !item.sections.some((s) => s.anchor === chunk.anchor)) {
      item.sections.push({ anchor: chunk.anchor, path: chunk.path, weak: hit.weak });
    }
  }
  return [...byId.values()].sort((a, b) => Number(a.weak) - Number(b.weak) || b.fusion - a.fusion);
}
