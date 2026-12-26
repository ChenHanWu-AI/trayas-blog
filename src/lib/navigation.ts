import { getCollection } from 'astro:content';

async function buildNavigation() {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  const columns = new Map<string, typeof posts>();
  // Keep equal dates and scores independent of filesystem traversal order.
  posts.sort((a, b) => a.id.localeCompare(b.id, 'en'));
  const candidates = new Map<string, typeof posts>();
  const positions = new Map<string, number>();
  for (const post of posts) {
    const col = post.data.column;
    if (!columns.has(col)) columns.set(col, []);
    columns.get(col)!.push(post);
    // Retain four per column (the current post is excluded later).
    // Every other article capable of outranking these must share a tag.
    const keys = ['column:' + col, ...post.data.tags.map((t) => 'tag:' + t)];
    for (const key of keys) {
      if (!candidates.has(key)) candidates.set(key, []);
      const bucket = candidates.get(key)!;
      if (key.startsWith('tag:') || bucket.length < 4) bucket.push(post);
    }
  }
  for (const group of columns.values()) {
    group.sort((a, b) => +b.data.date - +a.data.date);
    group.forEach((post, i) => positions.set(post.id, i));
  }
  function relatedPosts(entry: (typeof posts)[number]) {
    const keys = ['column:' + entry.data.column, ...entry.data.tags.map((t) => 'tag:' + t)];
    const pool = new Set(keys.flatMap((key) => candidates.get(key) ?? []));
    return [...pool]
      .filter((p) => p.id !== entry.id)
      .map((p) => ({
        p,
        score:
          (p.data.column === entry.data.column ? 2 : 0) +
          p.data.tags.filter((t) => entry.data.tags.includes(t)).length,
      }))
      .sort((a, b) => b.score - a.score || a.p.id.localeCompare(b.p.id, 'en'))
      .slice(0, 3)
      .map((x) => x.p);
  }
  return { relatedPosts, columns, positions };
}

let pending: ReturnType<typeof buildNavigation> | undefined;
export function navigation() {
  if (import.meta.env.DEV) return buildNavigation();
  return (pending ??= buildNavigation());
}
