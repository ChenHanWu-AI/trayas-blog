import { getCollection } from 'astro:content';
import { pairErrors } from './pairs.mjs';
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
  const planned = new Set(chapters.map((c) => c.order));

  const errors: string[] = pairErrors(zh, en);
  const commentOwners = new Map<string, string>();
  for (const { id, data } of [...zh, ...en]) {
    if (data.series && !data.commentKey) errors.push(`${id}: 系列文章缺少 commentKey`);
    // 与 Artalk 实际使用的默认路径一致，允许同一文章的译本共享评论。
    const key = data.commentKey ?? `/${id}/`;
    const owner = commentOwners.get(key);
    if (owner && owner !== id) errors.push(`${id}: commentKey 与 ${owner} 冲突`);
    commentOwners.set(key, id);
    for (const order of data.relatedChapters ?? []) {
      if (!planned.has(order)) errors.push(`${id}: relatedChapters 中的 ${order} 不在系列骨架里`);
    }
  }

  // 1. frontmatter column 必须与目录名一致
  for (const post of [...zh, ...en]) {
    const dirColumn = post.id.split('/')[0];
    if (post.data.column !== dirColumn) {
      errors.push(
        `${post.id}: frontmatter column="${post.data.column}" 与目录 "${dirColumn}" 不一致`,
      );
    }
  }

  // 2. 同一篇（同 id）中英两版的 series / order 必须一致
  for (const zhPost of zh) {
    const enPost = enById.get(zhPost.id);
    if (!enPost) continue;
    if ([...zhPost.data.solutions].sort().join(',') !== [...enPost.data.solutions].sort().join(',')) {
      errors.push(`${zhPost.id}: 中英文 solutions 不一致`);
    }
    if (zhPost.data.commentKey !== enPost.data.commentKey) {
      errors.push(`${zhPost.id}: 中英文 commentKey 不一致`);
    }

    if (zhPost.data.series !== enPost.data.series) {
      errors.push(
        `${zhPost.id}: series 不一致（zh=${zhPost.data.series ?? '—'} / en=${enPost.data.series ?? '—'}）`,
      );
    }

    if ((zhPost.data.order ?? null) !== (enPost.data.order ?? null)) {
      errors.push(
        `${zhPost.id}: order 不一致（zh=${zhPost.data.order ?? '—'} / en=${enPost.data.order ?? '—'}）`,
      );
    }

    // 3. 中文属于系列，英文版却漏写 series / order
    if (zhPost.data.series && (!enPost.data.series || enPost.data.order === undefined)) {
      errors.push(
        `${zhPost.id}: 中文属于系列 "${zhPost.data.series}"，英文版漏写 series 或 order`,
      );
    }
  }

  // 4. 属于本系列的文章，order 必须在骨架里，否则系列页看不到
  for (const post of [...zh, ...en]) {
    if (post.data.series !== seriesMeta.id) continue;
    if (typeof post.data.order !== 'number') continue;
    if (!planned.has(post.data.order)) {
      errors.push(
        `${post.id}: order=${post.data.order} 不在系列骨架里，系列页不会显示这一章`,
      );
    }
  }

  // 5. 属于本系列的文章必须写 order（否则系列页按 order 匹配不到，会静默消失）
  for (const post of [...zh, ...en]) {
    if (post.data.series !== seriesMeta.id) continue;
    if (typeof post.data.order !== 'number') {
      errors.push(
        `${post.id}: series=${seriesMeta.id} 但没有写 order，系列页无法定位这一章`,
      );
    }
  }

  // 6. 同一语言下，同一 series + order 只能对应一篇文章（重复会被 Map 静默覆盖）
  for (const [lang, posts] of [['zh', zh], ['en', en]] as const) {
    const seen = new Map<number, string>();
    for (const post of posts) {
      if (post.data.series !== seriesMeta.id) continue;
      if (typeof post.data.order !== 'number') continue;
      const prev = seen.get(post.data.order);
      if (prev) {
        errors.push(
          `${lang}: order=${post.data.order} 重复，${prev} 与 ${post.id} 会互相覆盖`,
        );
      } else {
        seen.set(post.data.order, post.id);
      }
    }
  }

  // 7. 写了 order 却没写 series（order 只对系列有意义，否则会静默不生效）
  for (const post of [...zh, ...en]) {
    if (typeof post.data.order === 'number' && !post.data.series) {
      errors.push(
        `${post.id}: 写了 order=${post.data.order} 但没有 series，系列页不会收录`,
      );
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `内容一致性校验失败（${errors.length} 处）：\n` + errors.map((e) => `  · ${e}`).join('\n'),
    );
  }
}
