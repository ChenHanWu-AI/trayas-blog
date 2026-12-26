import { z } from 'astro:content';
import { load, JSON_SCHEMA } from 'js-yaml';
import taxonomy from './solution-taxonomy.yaml?raw';

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const label = z
  .object({
    zh: z.string().trim().min(1),
    en: z
      .string()
      .trim()
      .min(1)
      .refine((s) => !/[\u4e00-\u9fff]/.test(s), '英文含中文'),
  })
  .strict();
const labels = z.record(slug, label);
const parse = (raw: string, filename: string) => load(raw, { schema: JSON_SCHEMA, filename });
export const { industries, scenarios, platforms } = z
  .object({
    industries: labels,
    scenarios: labels,
    platforms: labels,
  })
  .strict()
  .parse(parse(taxonomy, 'solution-taxonomy.yaml'));

const schema = z
  .object({
    id: slug,
    title: label,
    summary: label,
    industry: slug.refine((id) => Object.hasOwn(industries, id), '未知行业'),
    scenario: slug.refine((id) => Object.hasOwn(scenarios, id), '未知场景'),
    platforms: z
      .array(slug.refine((id) => id !== 'multi' && Object.hasOwn(platforms, id), '未知平台'))
      .default([]),
    aliases: z.array(z.string().trim().min(1)).default([]),
    steps: z.array(label).min(1).optional(),
    updated: z.string().date().optional(),
  })
  .strict();
export type Solution = Omit<z.infer<typeof schema>, 'aliases'> & { aliases?: string[]; demo?: boolean };
const files = import.meta.glob<string>('./solutions/*.yaml', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const names = new Map<string, string>();
export const solutions: Solution[] = Object.entries(files).map(([path, raw]) => {
  const id = path.split('/').pop()!.slice(0, -5);
  const parsed = schema.omit({ id: true }).safeParse(parse(raw, path));
  if (!slug.safeParse(id).success || !parsed.success)
    throw new Error(path + ': ' + (parsed.success ? '无效 ID' : parsed.error.message));
  const data = parsed.data;
  if (new Set(data.platforms).size !== data.platforms.length) throw new Error(path + ': 平台重复');
  for (const name of [id, data.title.zh, data.title.en, ...data.aliases]) {
    const key = name
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s_-]+/g, '');
    const owner = names.get(key);
    if (owner && owner !== id) throw new Error(path + ': 名称或别名已用于 ' + owner);
    names.set(key, id);
  }
  return { id, ...data };
});

export const examples = (
  [
    {
      id: 'qianchuan',
      industry: 'ecommerce',
      scenario: 'advertising',
      platforms: ['douyin'],
      title: { zh: '巨量千川投放复盘', en: 'Qianchuan campaign reviews' },
      summary: {
        zh: '将广告计划、素材和成交数据放在一起，定位投放效果变化的原因。',
        en: 'Compare campaigns, creative assets and orders to understand changes in ad performance.',
      },
    },
    {
      id: 'jd-ads',
      industry: 'ecommerce',
      scenario: 'advertising',
      platforms: ['jd'],
      title: { zh: '京东广告计划诊断', en: 'JD.com campaign diagnostics' },
      summary: {
        zh: '从展现、点击到成交，逐步排查广告转化问题。',
        en: 'Trace conversion issues from impressions and clicks to orders.',
      },
    },
    {
      id: 'product-video',
      industry: 'ecommerce',
      scenario: 'content',
      platforms: ['douyin', 'tmall', 'jd'],
      title: { zh: '商品短视频批量生成', en: 'Product video production' },
      summary: {
        zh: '复用商品素材，按各平台规格生成视频。',
        en: 'Reuse product assets across multiple video formats.',
      },
    },
    {
      id: 'tmall-profit',
      industry: 'ecommerce',
      scenario: 'analytics',
      platforms: ['tmall'],
      title: { zh: '天猫店铺利润核算', en: 'Tmall store profitability' },
      summary: {
        zh: '按订单汇总销售、退款和推广支出。',
        en: 'Reconcile sales, refunds and advertising costs by order.',
      },
    },
    {
      id: 'manuals',
      industry: 'manufacturing',
      scenario: 'content',
      platforms: [],
      title: { zh: '设备操作手册生成', en: 'Equipment manuals' },
      summary: {
        zh: '从设备资料提取信息，整理成供工程师审核的手册初稿。',
        en: 'Turn equipment specifications into draft manuals for engineering review.',
      },
    },
  ] satisfies Solution[]
).map((item) => ({ ...item, demo: true }));
