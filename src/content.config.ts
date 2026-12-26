import { COLUMNS } from './data/columns';
export { COLUMNS, COLUMN_IDS, layerNamesEn } from './data/columns';
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const blogSchema = z
  .object({
    title: z.string().trim().min(1),
    description: z.string().optional(),
    tldr: z.string().optional(),
    sources: z
      .array(
        z.object({
          title: z.string().trim().min(1),
          url: z
            .string()
            .url()
            .regex(/^https?:\/\//i),
        }),
      )
      .optional(),
    relatedChapters: z.array(z.number().int().nonnegative()).optional(),
    solutions: z.array(z.string().min(1)).default([]),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    column: z.enum(COLUMNS.map((c) => c.id) as [string, ...string[]]),
    topic: z.string().optional(),
    series: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .optional(),
    commentKey: z.string().trim().min(1).optional(),
    order: z.number().optional(),
    tags: z.array(z.string()).default([]),
    layer: z.string().optional(),
    draft: z.boolean().default(false),
    lang: z.enum(['zh', 'en']).optional(),
    translatedFrom: z.string().optional(),
  })
  .refine((data) => !data.updated || data.updated >= data.date, {
    path: ['updated'],
    message: 'Updated date precedes publication / 更新日期不能早于发布日期',
  });

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: blogSchema,
});

const blogEn = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/en/blog' }),
  schema: blogSchema,
});

export const collections = { blog, blogEn };
