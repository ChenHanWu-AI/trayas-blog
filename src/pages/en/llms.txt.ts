import { config } from '../../../site.config.mjs';
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { seriesListing } from '../../lib/series';
import { solutionListing } from '../../lib/solutions';

const SITE = config.url;

export const GET: APIRoute = async () => {
  const posts = (await getCollection('blogEn', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf(),
  );

  const lines: string[] = [];
  lines.push('# ' + config.name + ' (English)');
  lines.push('');
  lines.push('> ' + config.en);
  lines.push('> Chinese edition: ' + SITE);
  lines.push('');
  lines.push('## Where to get data');
  lines.push('');
  if (config.webmcp !== false)
    lines.push(
      `Browser agents can use WebMCP to call open_search, open_article and switch_language. Rediscover tools after navigation. On an article, use get_current_article for section IDs and get_section_content for the text. Public navigation data: ${SITE}/webmcp.json`,
    );
  lines.push('');
  lines.push(`1. All pages: ${SITE}/sitemap-index.xml`);
  lines.push(
    `2. English search index (title / description / tags / body, JSON): ${SITE}/en/search-index.json`,
  );
  lines.push(`3. Full-text RSS: ${SITE}/en/rss.xml`);
  lines.push(
    `4. Structured data: application/ld+json on each page (WebSite / Organization / Person / BlogPosting / BreadcrumbList / DefinedTermSet).`,
  );
  lines.push(`5. English articles in Markdown: ${SITE}/en/llms-full.txt`);
  lines.push('');
  lines.push('## Site structure (7 layers)');
  lines.push('');
  lines.push('- L07 Observations — industry, product reviews, notes');
  lines.push('- L06 Delivery — scenarios, delivery methods, FDE role, ROI');
  lines.push('- L05 Engineering — evals, observability, cost, deployment');
  lines.push('- L04 Harness — loops, tools, permissions, context, memory, multi-agent');
  lines.push('- L03 Models — architecture, training, capability, evaluation');
  lines.push('- L02 Compute — chips, HBM, interconnect, clusters, cost');
  lines.push('- L01 Foundations — math intuition, ML basics, deep learning, languages');
  lines.push('');
  lines.push(...(await seriesListing('en', SITE)));
  lines.push(...(await solutionListing('en', SITE)));
  lines.push('## English articles');
  lines.push('');
  for (const p of posts) {
    const d = p.data.date.toISOString().slice(0, 10);
    lines.push(`- [${p.data.title}](${SITE}/en/${p.id}/) — ${d}${p.data.tldr ? '：' + p.data.tldr : ''}`);
  }
  lines.push('');
  lines.push('Author: ' + config.author, 'Source: ' + SITE);
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
