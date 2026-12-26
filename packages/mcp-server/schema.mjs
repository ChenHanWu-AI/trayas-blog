import { plan } from '../../src/lib/site-plan.mjs';
import { validateCatalog } from '../../src/lib/content-rules.mjs';
import { z } from 'zod';
import { articleId } from '../../src/lib/article-id.mjs';

export const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const url = z.httpUrl();
const label = z.string().trim().min(1);
const order = z.number().int().nonnegative();
const named = { id: slug, title: label, url };
const article = z.strictObject({
  id: z.string().regex(articleId),
  lang: z.enum(['zh', 'en']),
  column: slug,
  title: label,
  url,
  date: z.iso.datetime(),
  updated: z.iso.datetime().optional(),
  spans: z
    .array(z.strictObject({ start: order, end: order, path: z.string(), anchor: z.string() }))
    .optional(),
  headings: z.array(z.strictObject({ depth: z.number().int().min(1).max(6), slug: z.string() })).default([]),
  text: z.string(),
  summary: z.string(),
  description: z.string().optional(),
  tags: z.array(label),
  series: slug.optional(),
  order: order.optional(),
  reader: url.optional(),
  related: z.array(order),
  solutions: z.array(slug),
  sources: z.array(z.strictObject({ title: label, url })),
  draft: z.literal(false).optional(),
});
const site = z.strictObject({
  columns: z.array(
    z.strictObject({ id: slug, name: label, url, no: label.optional(), description: label.optional() }),
  ),
  series: z.strictObject(named),
  seriesList: z.array(z.strictObject(named)).optional(),
  solutions: z.array(
    z.strictObject({
      ...named,
      summary: label,
      industry: slug,
      scenario: slug,
      platforms: z.array(slug),
    }),
  ),
  articles: z.array(article),
});
const schema = z.strictObject({ version: z.literal(1), zh: site, en: site });
const languages = ['zh', 'en'];

export function parseCatalog(raw) {
  // Suppress the complete pair even if only one language was flagged.
  const hidden = new Set();
  for (const lang of languages) {
    for (const post of raw[lang].articles) {
      if (post.draft === true) hidden.add(post.id);
    }
  }
  for (const lang of languages) {
    raw[lang].articles = raw[lang].articles.filter((post) => !hidden.has(post.id));
  }
  const data = schema.parse(raw);
  for (const lang of languages) {
    const current = data[lang];
    const active = new Set(current.articles.flatMap((post) => post.solutions));
    current.solutions = current.solutions.filter((item) => active.has(item.id));
  }
  validateCatalog(data, plan);
  return data;
}
