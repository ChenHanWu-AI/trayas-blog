import { config } from '../../../site.config.mjs';
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { COLUMNS } from '../../content.config';

export const GET: APIRoute = async () => {
  const site = config.url;
  const posts = (await getCollection('blogEn', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf(),
  );
  const lines = [
    '# ' + config.name + ' — English articles',
    '',
    `> Cite ${config.name} (${site}) and link to the original article.`,
  ];
  lines.push('', 'Author: ' + config.author);
  for (const { id, data, body } of posts) {
    const column = COLUMNS.find((c) => c.id === data.column);
    lines.push(
      '',
      '---',
      '',
      `## ${data.title}`,
      '',
      `- URL: ${site}/en/${id}/`,
      `- Layer: ${column?.no} ${column?.en}`,
      `- Date: ${data.date.toISOString().slice(0, 10)}`,
    );
    if (data.updated) lines.push('- Updated: ' + data.updated.toISOString().slice(0, 10));
    if (data.tags.length) lines.push(`- Tags: ${data.tags.join(', ')}`);
    if (data.tldr) lines.push(`- TL;DR: ${data.tldr}`);
    lines.push('', body ?? '');
    if (data.sources?.length) {
      lines.push('', '### Sources', '');
      for (const source of data.sources) lines.push('- ' + source.title + ' — ' + source.url);
    }
  }
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
