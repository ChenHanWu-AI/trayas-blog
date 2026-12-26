import { z } from 'zod';
import { loadCatalog } from './catalog.mjs';

import { articleId } from '../../src/lib/article-id.mjs';
export { slug } from './schema.mjs';

export const lang = z.enum(['zh', 'en']).default('zh');
export const id = z.string().regex(articleId).describe('column/slug, without language or extension');
const offset = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0);
export const pagination = { offset, limit: z.number().int().min(1).max(30).default(10) };
export const chunk = { offset, length: z.number().int().min(1).max(16000).default(8000) };

export function register(server, name, description, fields, handler) {
  server.registerTool(
    name,
    {
      description,
      inputSchema: z.strictObject({ lang, ...fields }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      const data = await loadCatalog();
      const result = handler(data[args.lang], args, data);
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
    },
  );
}
