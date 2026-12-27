// @ts-check
// Use your production origin (no subdirectory). Keep the trailing slash off.
/**
 * @type {{
 *   url: string, name: string, author: string, authorEn?: string, organization?: string,
 *   logo: string, zh: string, en: string, webmcp?: boolean, analytics?: boolean, comments: boolean
 * }}
 */
export const config = {
  url: 'https://example.com',
  name: 'Trayas AI',
  author: 'Trayas',
  logo: '/brand/logo-lockup.webp', // Set to '' for a text wordmark
  zh: '从算力到模型，从上下文到 Harness —— 一个工程师视角的 AI 分层笔记。',
  en: 'From compute to models, from context to harness — an engineer’s notes on building AI agents.',
  webmcp: true,
  analytics: false,
  comments: false, // Requires your own same-origin Artalk at /artalk/
};
const origin = new URL(config.url);
if (!['https:', 'http:'].includes(origin.protocol) || origin.origin !== config.url)
  throw new Error('Use an HTTP(S) origin without a path or trailing slash in site.config.mjs');
