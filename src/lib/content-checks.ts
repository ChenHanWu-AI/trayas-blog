import { getCollection } from 'astro:content';
import { validatePair, validatePost } from './content-rules.mjs';
import { COLUMN_IDS } from '../data/columns';
import { solutions } from '../data/solutions';
import { pairErrors } from './pairs.mjs';
import { outlines } from './series';
import { chapters, seriesMeta } from '../data/claude-code-series';

/**
 * 构建期内容校验。
 *
 * 三条链路用的是不同的键（系列页用 series+order，hreflang 用 id），
 * 这里把它们锁在一起，任何分叉都在构建阶段报错，不会悄悄上线。
 */
let cached: Promise<void> | null = null;

export function validateContent(): Promise<void> {
  if (!cached) cached = runValidate();
  return cached;
}

async function runValidate(): Promise<void> {
  const zh = await getCollection('blog', ({ data }) => !data.draft);
  const en = await getCollection('blogEn', ({ data }) => !data.draft);
  const enById = new Map(en.map((p) => [p.id, p]));
  const plan = {
    outlines,
    series: seriesMeta.id,
    orders: chapters.map((c) => c.order),
    columns: COLUMN_IDS,
    solutions: new Set(solutions.map((s) => s.id)),
  };

  const errors: string[] = pairErrors(zh, en);
  const commentOwners = new Map<string, string>();
  for (const { id, data } of [...zh, ...en]) {
    if (data.series && !data.commentKey) errors.push(`${id}: 系列文章缺少 commentKey`);
    // 与 Artalk 实际使用的默认路径一致，允许同一文章的译本共享评论。
    const key = data.commentKey ?? `/${id}/`;
    const owner = commentOwners.get(key);
    if (owner && owner !== id) errors.push(`${id}: commentKey 与 ${owner} 冲突`);
    commentOwners.set(key, id);
    try {
      validatePost(id, data, plan);
    } catch (error) {
      errors.push(String(error));
    }
  }

  for (const post of zh) {
    const translation = enById.get(post.id);
    if (!translation) continue; // Already reported by pairErrors.
    try {
      validatePair(post.id, post.data, translation.data);
    } catch (error) {
      errors.push(String(error));
    }
  }

  // 同一语言下，同一 series + order 只能对应一篇文章（重复会被 Map 静默覆盖）
  for (const [lang, posts] of [
    ['zh', zh],
    ['en', en],
  ] as const) {
    const seen = new Map<string, string>();
    for (const post of posts) {
      if (!post.data.series) continue;
      if (typeof post.data.order !== 'number') continue;
      const key = post.data.series + ':' + post.data.order;
      const prev = seen.get(key);
      if (prev) {
        errors.push(`${lang}: order=${post.data.order} 重复，${prev} 与 ${post.id} 会互相覆盖`);
      } else {
        seen.set(key, post.id);
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `内容一致性校验失败（${errors.length} 处）：\n` + errors.map((e) => `  · ${e}`).join('\n'),
    );
  }
}
