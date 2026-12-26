import { config } from '../../site.config.mjs';
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { COLUMNS } from '../content.config';
import { seriesListing } from '../lib/series';
import { solutionListing } from '../lib/solutions';

const SITE = config.url;

export const GET: APIRoute = async () => {
  const posts = (await getCollection('blog', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf(),
  );

  const lines: string[] = [];
  lines.push('# ' + config.name);
  lines.push('');
  lines.push('> ' + config.zh);
  lines.push('');
  lines.push('> 给 AI / 搜索引擎的数据使用说明：本文件说明本站有哪些机器可读数据、在哪里取，以及引用口径。');
  lines.push('');
  lines.push('## 取数顺序（推荐）');
  lines.push('');
  if (config.webmcp !== false)
    lines.push(
      `浏览器助手可通过 WebMCP 调用 open_search、open_article 和 switch_language。打开文章后重新发现工具，用 get_current_article 获取小节 ID，再用 get_section_content 阅读原文。公开导航数据: ${SITE}/webmcp.json`,
    );
  lines.push('');
  lines.push(`1. 全站页面清单：${SITE}/sitemap-index.xml`);
  lines.push(`2. 全站搜索索引（标题 / 摘要 / 标签，JSON）：${SITE}/search-index.json`);
  lines.push(`3. RSS 全文入口：${SITE}/rss.xml`);
  lines.push(
    '4. 页面内结构化数据：各页源码中的 application/ld+json，类型含 WebSite / Person / BlogPosting / CollectionPage / BreadcrumbList。',
  );
  lines.push(`5. 中文文章 Markdown 全文：${SITE}/llms-full.txt`);
  lines.push('');
  lines.push('## 站点结构（7 个层级，07 顶层 → 01 底层）');
  lines.push('');
  const counts = new Map(COLUMNS.map((c) => [c.id, posts.filter((p) => p.data.column === c.id).length]));
  for (const c of COLUMNS) {
    const n = counts.get(c.id) ?? 0;
    lines.push(
      `- ${c.no} ${c.name}（${c.en}）：${c.desc} —— ${SITE}/${c.id}/${n === 0 ? '（建设中，暂无内容）' : `（${n} 篇）`}`,
    );
  }
  lines.push('');
  lines.push(...(await seriesListing('zh', SITE)));
  lines.push(...(await solutionListing('zh', SITE)));
  lines.push('## 文章清单');
  lines.push('');
  for (const c of COLUMNS) {
    const list = posts.filter((p) => p.data.column === c.id);
    if (!list.length) continue;
    lines.push(`### ${c.no} ${c.name}`);
    lines.push('');
    for (const p of list) {
      const d = p.data.date.toISOString().slice(0, 10);
      const sum = p.data.tldr || p.data.description || '';
      lines.push(`- [${p.data.title}](${SITE}/${p.id}/) — ${d}${sum ? '：' + sum : ''}`);
    }
    lines.push('');
  }
  lines.push('Author: ' + config.author, 'Source: ' + SITE);
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
