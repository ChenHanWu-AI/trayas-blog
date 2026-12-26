// Shared by Astro, the browser and Node MCP. No runtime package or model.
// BM25S eager sparse scoring, https://arxiv.org/abs/2407.03618
export const normalize = (value) => value.normalize('NFKC').toLowerCase();
const segmenter =
  typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;

export function tokenize(text) {
  const tokens = [];
  // Match Han runs separately so adjacent English identifiers stay intact.
  for (const [part] of normalize(text).matchAll(
    /\p{Script=Han}+|[\p{Script=Latin}\p{N}]+(?:[._-][\p{Script=Latin}\p{N}]+)*(?:\+\+|#)?/gu,
  )) {
    if (!/^\p{Script=Han}/u.test(part)) tokens.push(part);
    else if (!segmenter) {
      for (const char of part) tokens.push(char);
    } else for (const word of segmenter.segment(part)) tokens.push(word.segment);
  }
  return tokens;
}

export function plainText(markdown) {
  return markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, ' ')
    .replace(/[*>\x60~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** @param {{title: string, tags: string[], text: string, seriesTitle?: string, summary?: string, description?: string}} post */
export function articleRow(post) {
  const description = [...new Set([post.description, post.summary].filter(Boolean))].join(' ');
  return {
    title: post.title,
    ...(post.seriesTitle && { seriesTitle: post.seriesTitle }),
    tags: post.tags,
    description,
    body: plainText(post.text),
  };
}

function fields(row) {
  const slug = row.url?.split(/[?#]/, 1)[0].split('/').filter(Boolean).at(-1) || '';
  const alias = /[-_]/.test(slug) ? slug + ' ' + slug.replace(/[-_]/g, ' ') : slug;
  return [
    row.title,
    [...row.tags, row.seriesTitle].filter(Boolean).join(' '),
    row.description || '',
    row.body || '',
    alias,
  ];
}

// Lucene-style BM25 term contribution (without the constant k1 + 1).
export function contribution(tf, length, average, count, df, k1 = 1.2, b = 0.75) {
  const idf = Math.log1p((count - df + 0.5) / (df + 0.5));
  return (idf * tf) / (tf + k1 * (1 - b + (b * length) / average));
}

const weights = [4, 2.5, 1.5, 1, 0.5];
export function buildIndex(rows) {
  const matrix = new Map();
  const docs = rows.map(fields);
  for (const [field, weight] of weights.entries()) {
    const counts = docs.map((doc) => {
      const terms = tokenize(doc[field]);
      const tf = new Map();
      for (const term of terms) tf.set(term, (tf.get(term) || 0) + 1);
      return { length: terms.length, tf };
    });
    const avg = counts.reduce((sum, doc) => sum + doc.length, 0) / rows.length || 1;
    const df = new Map();
    for (const { tf } of counts) {
      for (const term of tf.keys()) df.set(term, (df.get(term) || 0) + 1);
    }
    counts.forEach(({ length, tf }, id) => {
      for (const [term, freq] of tf) {
        if (!matrix.has(term)) matrix.set(term, new Map());
        const column = matrix.get(term);
        const score = weight * contribution(freq, length, avg, rows.length, df.get(term));
        column.set(id, (column.get(id) || 0) + score);
      }
    });
  }
  // One column per term, alternating document ordinal and precomputed score.
  return Object.fromEntries(
    Array.from(matrix, ([term, column]) => [
      term,
      [...column].sort(([a], [b]) => a - b).flatMap(([id, score]) => [id, +score.toPrecision(8)]),
    ]),
  );
}

async function digest(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
}

export async function serialize(rows) {
  const columns = buildIndex(rows);
  return { version: 1, columns, checksum: await digest([rows.map(fields), columns]) };
}

export async function prepare(rows, saved) {
  const normalized = rows.map((row) => fields(row).map(normalize));
  if (
    saved?.version === 1 &&
    saved.columns &&
    globalThis.crypto?.subtle &&
    saved.checksum === (await digest([rows.map(fields), saved.columns]))
  ) {
    return { rows, normalized, columns: saved.columns, precomputed: true };
  }
  // Recompute only from the caller's current public rows, never stale postings.
  return { rows, normalized, columns: buildIndex(rows), precomputed: false };
}

// Require literal punctuation when the tokenizer would otherwise drop it.
// Keep recognized identifiers (C++, C#, Node.js) on the BM25 path.
function queryPart(part) {
  const tokens = tokenize(part);
  const symbols = (value) => value.replace(/[\p{Script=Han}\p{Script=Latin}\p{N}]/gu, '');
  return { part, terms: symbols(part) === symbols(tokens.join('')) ? [...new Set(tokens)] : [] };
}

export function rank({ rows, columns, normalized }, query, limit = Infinity, accept = () => true) {
  const text = normalize(query.trim());
  if (!text) return [];
  const groups = [...new Set(text.split(/\s+/))].map(queryPart);
  const tokens = [...new Set(groups.flatMap((group) => group.terms))];
  const scores = new Map();
  for (const term of tokens) {
    const postings = Object.hasOwn(columns, term) ? columns[term] : [];
    for (let i = 0; i < postings.length; i += 2) {
      const id = postings[i];
      if (!scores.has(id)) scores.set(id, new Map());
      scores.get(id).set(term, postings[i + 1]);
    }
  }

  // Check each missing group against the same document. Another document's
  // exact match must never disable a substring or cross-boundary Han match.
  const hits = [];
  for (let id = 0; id < rows.length; id++) {
    if (!accept(id)) continue;
    const exact = scores.get(id);
    let bonus = 0;
    let complete = true;
    const matched = new Set();
    for (const { part, terms } of groups) {
      if (terms.length && terms.every((term) => exact?.has(term))) {
        for (const term of terms) matched.add(term);
        continue;
      }
      const values = normalized[id];
      const field = values.findIndex((value) => value.includes(part));
      if (field < 0) {
        complete = false;
        break;
      }
      bonus += weights[field] * 0.05;
    }
    if (!complete) continue;
    let score = bonus;
    for (const term of matched) score += exact.get(term);
    hits.push({ id, score, matched: matched.size, partial: bonus > 0 });
  }
  return hits
    .sort((a, b) => Number(a.partial) - Number(b.partial) || b.score - a.score || a.id - b.id)
    .slice(0, limit);
}
