import { config } from '../../site.config.mjs';
// ---- 栏目：数组顺序 = 展示顺序（07 顶层 → 01 底层）----
export const COLUMNS = [
  {
    id: 'observations',
    descEn: 'Industry, product reviews, notes',
    no: '07',
    name: '观察',
    en: 'Observations',
    tagline: '第 07 层 · 看见正在发生的事',
    desc: '产业 · 产品评测 · 随笔',
    seo: {
      kw: '人工智能行业观察',
      desc: '人工智能行业观察：AI 产品评测、产业动态与一线随笔。' + config.name + ' 第 07 层。',
    },
    topics: ['产业', '产品评测', '随笔'],
    hero: '/images/hero-observations.webp',
  },
  {
    id: 'delivery',
    descEn: 'Scenarios, delivery methods, FDE role, ROI',
    no: '06',
    name: '落地',
    en: 'Delivery',
    tagline: '第 06 层 · 把能力变成可交付的东西',
    desc: '行业场景 · 交付方法 · FDE 角色 · 商业与 ROI · 案例复盘',
    seo: {
      kw: 'AI 落地',
      desc: 'AI 落地：行业场景、交付方法、FDE 角色、商业与 ROI、案例复盘。' + config.name + ' 第 06 层。',
    },
    topics: ['行业场景', '交付方法', 'FDE 角色', '商业与 ROI', '案例复盘'],
    hero: '/images/hero-delivery.webp',
  },
  {
    id: 'engineering',
    descEn: 'Evals, observability, cost, deployment',
    no: '05',
    name: '工程',
    en: 'Engineering',
    tagline: '第 05 层 · 让它稳定、可观测、可负担',
    desc: 'Eval · 可观测性 · 成本 · 部署与合规',
    seo: {
      kw: '提示词工程与 AI 工程化',
      desc: '提示词工程与 AI 工程化：Eval、可观测性、成本、部署与合规。' + config.name + ' 第 05 层。',
    },
    topics: ['Eval', '可观测性', '成本', '部署与合规'],
    hero: '/images/hero-engineering.webp',
  },
  {
    id: 'harness',
    descEn: 'Loops, tools, permissions, context, memory, multi-agent',
    no: '04',
    name: 'Harness',
    en: 'Harness',
    tagline: '第 04 层 · 让模型把事做完整的那些外壳',
    desc: '循环 · 工具 · 权限 · 上下文工程 · 记忆 · 多 Agent · 生态 · 源码拆解',
    seo: {
      kw: 'AI Agent 与 Harness',
      desc:
        'AI Agent 与 Harness：循环、工具调用、权限系统、上下文工程、记忆、多 Agent。' +
        config.name +
        ' 第 04 层。',
    },
    topics: ['循环', '工具', '权限', '上下文工程', '记忆', '多 Agent', '生态', '源码拆解'],
    hero: '/images/hero-harness.webp',
  },
  {
    id: 'models',
    descEn: 'Architecture, training, capability, evaluation',
    no: '03',
    name: '模型',
    en: 'Models',
    tagline: '第 03 层 · 智能本身从哪来',
    desc: '架构 · 训练 · 能力 · 评测',
    seo: {
      kw: '大模型原理',
      desc: '大模型原理：架构、训练、能力与评测，含世界模型与推理模型。' + config.name + ' 第 03 层。',
    },
    topics: ['架构', '训练', '能力', '评测'],
    hero: '/images/hero-models.webp',
  },
  {
    id: 'compute',
    descEn: 'Chips, HBM, interconnect, clusters, cost',
    no: '02',
    name: '算力',
    en: 'Compute',
    tagline: '第 02 层 · AI 跑在什么之上',
    desc: '芯片 · 内存与存储 · 互联与超节点 · 集群与数据中心 · 性能与成本',
    seo: {
      kw: 'AI 算力',
      desc:
        'AI 算力：芯片、HBM 显存、互联与超节点、集群与数据中心、性能与成本。' + config.name + ' 第 02 层。',
    },
    topics: ['芯片', '内存与存储', '互联与超节点', '集群与数据中心', '性能与成本'],
    hero: '/images/hero-compute.webp',
  },
  {
    id: 'foundations',
    descEn: 'Math intuition, ML basics, deep learning, languages',
    no: '01',
    name: '基础',
    en: 'Foundations',
    tagline: '第 01 层 · 看懂 AI 所需的底子',
    desc: '数学与直觉 · 机器学习入门 · 深度学习 · 编程语言与生态',
    seo: {
      kw: '机器学习与深度学习',
      desc: '机器学习与深度学习：数学直觉、入门路径、神经网络与编程语言生态。' + config.name + ' 第 01 层。',
    },
    topics: ['数学与直觉', '机器学习入门', '深度学习', '编程语言与生态'],
    hero: '/images/hero-foundations.webp',
  },
] as const;

export const COLUMN_IDS = COLUMNS.map((c) => c.id) as readonly string[];
export const layerNamesEn = Object.fromEntries(COLUMNS.map((c) => [c.id, c.en]));

export function columnInfo(column: (typeof COLUMNS)[number], lang: 'zh' | 'en') {
  return { no: column.no, description: lang === 'en' ? column.descEn : column.desc };
}
