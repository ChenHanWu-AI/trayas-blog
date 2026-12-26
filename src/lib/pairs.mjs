import pairs from '../data/tag-pairs.json' with { type: 'json' };

for (const pair of pairs) {
  if (!Array.isArray(pair) || pair.length !== 2 || pair.some((name) => typeof name !== 'string')) {
    throw new Error('Expected [Chinese, English] in tag-pairs.json: ' + JSON.stringify(pair));
  }
}

export const TAG_PAIRS = Object.fromEntries(pairs);
export const REVERSE_TAG_PAIRS = Object.fromEntries(pairs.map(([zh, en]) => [en, zh]));
for (const side of [0, 1]) {
  const seen = new Set();
  for (const pair of pairs) {
    const name = pair[side];
    if (
      !name.trim() ||
      name !== name.trim() ||
      /[\\/:*?"<>|#%\u0000-\u001f]/.test(name) ||
      name.endsWith('.') ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) ||
      /^\.{1,2}$/.test(name) ||
      (side && /[\u4e00-\u9fff]/.test(name))
    ) {
      throw new Error('Invalid tag pair: ' + JSON.stringify(pair));
    }
    const key = name.normalize('NFKC').toLowerCase();
    if (seen.has(key)) throw new Error('Duplicate tag translation: ' + name);
    seen.add(key);
  }
}

export function pairErrors(zh, en) {
  const errors = [];
  const byId = (posts) => new Map(posts.filter((p) => !p.data.draft).map((p) => [p.id, p.data]));
  const cn = byId(zh),
    english = byId(en);
  for (const id of new Set([...cn.keys(), ...english.keys()])) {
    const left = cn.get(id),
      right = english.get(id);
    if (!left || !right) {
      errors.push(id + ': 缺少已发布的' + (left ? '英文' : '中文') + '版本，请同时发布或同时设为草稿');
      continue;
    }
    const tags = left.tags ?? [],
      translations = right.tags ?? [];
    const expected = tags.map((t) => (Object.hasOwn(TAG_PAIRS, t) ? TAG_PAIRS[t] : null));
    const missing = tags.filter((_, i) => !expected[i]);
    if (missing.length) errors.push(id + ': 请在 src/data/tag-pairs.json 登记 ' + missing.join(', '));
    if (new Set(tags).size !== tags.length || new Set(translations).size !== translations.length)
      errors.push(id + ': 同一文章不能重复填写标签');
    if (JSON.stringify(expected.sort()) !== JSON.stringify([...translations].sort()))
      errors.push(
        id + ': 英文标签应为 ' + JSON.stringify(expected) + '，实际为 ' + JSON.stringify(translations),
      );
  }
  return errors;
}
