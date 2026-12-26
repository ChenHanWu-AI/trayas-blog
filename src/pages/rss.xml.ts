import { feedHtml } from '../lib/feed.mjs';
import { config } from '../../site.config.mjs';
import type { APIRoute } from 'astro';
import { getCollection, render } from 'astro:content';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';

const SITE = config.url;

const xml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cdata = (s: string) => `<![CDATA[${s.split(']]>').join(']]]]><![CDATA[>')}]]>`;

export const GET: APIRoute = async () => {
  const posts = (await getCollection('blog', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf(),
  );

  const container = await AstroContainer.create();
  const items: string[] = [];

  for (const p of posts) {
    let html = '';
    try {
      const { Content } = await render(p);
      html = await container.renderToString(Content);
    } catch (cause) {
      throw new Error('RSS failed to render ' + p.id, { cause });
    }
    const url = `${SITE}/${p.id}/`;

    items.push(
      `<item>` +
        `<title>${xml(p.data.title)}</title>` +
        `<link>${url}</link>` +
        `<guid isPermaLink="true">${url}</guid>` +
        `<pubDate>${new Date(p.data.date.toISOString().slice(0, 10) + 'T00:00:00+08:00').toUTCString()}</pubDate>` +
        `<description>${xml(p.data.tldr ?? p.data.description ?? '')}</description>` +
        p.data.tags.map((t) => `<category>${xml(t)}</category>`).join('') +
        `<content:encoded>${cdata(feedHtml(html, url))}</content:encoded>` +
        `</item>`,
    );
  }

  const body =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">` +
    `<channel>` +
    `<title>${xml(config.name)}</title>` +
    `<link>${SITE}/</link>` +
    `<description>${xml(config.zh)}</description>` +
    `<language>zh-CN</language>` +
    `<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>` +
    `<atom:link xmlns:atom="http://www.w3.org/2005/Atom" href="${SITE}/rss.xml" rel="self" type="application/rss+xml"/>` +
    items.join('') +
    `</channel></rss>`;

  return new Response(body, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
};
