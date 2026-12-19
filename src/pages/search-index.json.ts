import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { solutionSearch } from '../lib/solutions';
import { COLUMNS } from '../content.config';

// 把 Markdown 压成纯文本，供站内搜索使用
function plain(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')          // 代码块整段去掉
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')     // 图片
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')   // 链接保留文字
    .replace(/[#>*`_~|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const GET: APIRoute = async () => {
  const posts = (await getCollection('blog', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );
  const items = posts.map((p) => {
    const col = COLUMNS.find((c) => c.id === p.data.column);
    const body = plain(p.body ?? '').slice(0, 20000);
    return {
      title: p.data.title,
      description: p.data.description ?? '',
      url: `/${p.id}/`,
      commentKey: p.data.commentKey ?? `/${p.id}/`,
      column: `${col?.no} ${col?.name}`,
      tags: p.data.tags,
      lang: 'zh',
      body,
    };
  });
  return new Response(JSON.stringify([...items, ...await solutionSearch('zh')]), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
