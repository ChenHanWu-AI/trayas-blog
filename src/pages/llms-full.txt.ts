import { config } from '../../site.config.mjs';
﻿import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { COLUMNS } from '../content.config';

const SITE = config.url;

export const GET: APIRoute = async () => {
  const posts = (await getCollection('blog', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );

  const out: string[] = [];
  out.push("# " + config.name + " — 全文导出");
  out.push('');
  out.push('> 本文件包含全部文章的 Markdown 原文，便于 AI / 搜索引擎直接取用。');
  out.push(`> 站点：${SITE}；生成时间：${new Date().toISOString().slice(0, 10)}`);
  out.push(`> 引用请标注：${config.name}（${SITE}）`);
  out.push('');
  out.push('---');
  out.push('');
  out.push('作者：' + config.author);
  for (const p of posts) {
    const col = COLUMNS.find((c) => c.id === p.data.column);
    out.push(`## ${p.data.title}`);
    out.push('');
    out.push(`- URL: ${SITE}/${p.id}/`);
    out.push(`- 栏目: ${col?.no} ${col?.name}`);
    out.push(`- 日期: ${p.data.date.toISOString().slice(0, 10)}`);
    if (p.data.updated) out.push('- 更新日期: ' + p.data.updated.toISOString().slice(0, 10));
    if (p.data.tags.length) out.push(`- 标签: ${p.data.tags.join(', ')}`);
    if (p.data.tldr) out.push(`- 一句话结论: ${p.data.tldr}`);
    out.push('');
    out.push(p.body ?? '');
    if (p.data.sources?.length) {
      out.push('', '### 参考来源', '');
      for (const source of p.data.sources) out.push('- ' + source.title + ' — ' + source.url);
    }
    out.push('');
    out.push('---');
    out.push('');
  }

  return new Response(out.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
