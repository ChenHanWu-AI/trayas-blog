/**
 * Claude Code 源码解读 —— 系列骨架（双语）
 *
 * 只写「应该有哪些章节」和它们的展示标题，不写状态、不登记文章 id。
 * 发布文章时只需在 frontmatter 写：
 *     series: claude-code
 *     order: 3
 * 系列页按 series + order 自动匹配到本章，不需要回来改这个文件。
 *
 * 状态由 lib/series.ts 按语言独立判断：
 *   - 该语言集合里有 series + order 匹配的文章 → published
 *   - 配了对应语言的外链                     → external
 *   - 都没有                                  → building（建设中 / Coming soon）
 */

type Bi = { zh: string; en: string };

export type SeriesModule = {
  id: string;
  no: string;
  title: Bi;
  desc: Bi;
};

export type SeriesChapter = {
  order: number;
  module: string;
  title: Bi;
  /** 站外文章链接（按语言分） */
  external?: { zh?: string; en?: string };
};

export const SERIES_ID = 'claude-code';

export const seriesMeta = {
  id: SERIES_ID,
  /** 完结后把这里改成 'completed'：导航和系列页会从「更新中」变成「已完结」 */
  status: 'ongoing' as 'ongoing' | 'completed',
  title: { zh: 'Claude Code 源码解读', en: 'Reading Claude Code' } as Bi,
  tagline: {
    zh: '从一次请求开始理解 Agent 架构',
    en: 'Agent architecture, one request at a time',
  } as Bi,
  lead: {
    zh: '从循环、工具和权限出发，看看一个编程助手如何完成真实任务。',
    en: 'Explore how a coding assistant uses tools, permissions and feedback to finish a task.',
  } as Bi,
  poster: '/images/series/claude-code-poster.png',
};

export const seriesStatusLabel = {
  ongoing: { zh: '更新中', en: 'Ongoing' },
  completed: { zh: '已完结', en: 'Completed' },
} as const;

export const modules: SeriesModule[] = [
  {
    id: 'engine',
    no: '01',
    title: { zh: '核心引擎', en: 'Core Engine' },
    desc: { zh: 'agent 能不能跑起来', en: 'Can the agent run at all' },
  },
  {
    id: 'security',
    no: '02',
    title: { zh: '安全与控制', en: 'Safety & Control' },
    desc: { zh: '跑起来会不会闯祸', en: 'Can it run without breaking things' },
  },
  {
    id: 'memory',
    no: '03',
    title: { zh: '智能与记忆', en: 'Intelligence & Memory' },
    desc: { zh: '能不能跑得久、记得住', en: 'Can it run long and remember' },
  },
  {
    id: 'planning',
    no: '04',
    title: { zh: '规划与任务', en: 'Planning & Tasks' },
    desc: { zh: '会不会拆活、有没有计划', en: 'Can it decompose work' },
  },
  {
    id: 'collab',
    no: '05',
    title: { zh: 'Agent 协作', en: 'Agent Collaboration' },
    desc: { zh: '一个人干不完怎么办', en: 'When one agent is not enough' },
  },
];

export const chapters: SeriesChapter[] = [
  {
    order: 0,
    module: 'engine',
    title: { zh: '导论：Harness Engineering', en: 'Intro: Harness Engineering' },
  },
  { order: 1, module: 'engine', title: { zh: 'Agent 循环', en: 'The Agent Loop' } },
  { order: 2, module: 'engine', title: { zh: '工具系统', en: 'The Tool System' } },
  { order: 3, module: 'engine', title: { zh: '系统提示词', en: 'The System Prompt' } },

  { order: 4, module: 'security', title: { zh: '权限系统', en: 'The Permission System' } },
  { order: 5, module: 'security', title: { zh: 'Hooks', en: 'Hooks' } },
  { order: 6, module: 'security', title: { zh: '设置层级', en: 'The Settings Hierarchy' } },

  { order: 7, module: 'memory', title: { zh: '上下文压缩', en: 'Context Compaction' } },
  { order: 8, module: 'memory', title: { zh: 'Memory 系统', en: 'The Memory System' } },
  { order: 9, module: 'memory', title: { zh: 'Skills', en: 'Skills' } },

  { order: 10, module: 'planning', title: { zh: 'Plan 模式', en: 'Plan Mode' } },
  { order: 11, module: 'planning', title: { zh: '任务系统', en: 'The Task System' } },

  { order: 12, module: 'collab', title: { zh: '子 Agent', en: 'Subagents' } },
  { order: 13, module: 'collab', title: { zh: 'Agent 团队', en: 'Agent Teams' } },
  { order: 14, module: 'collab', title: { zh: 'Worktree', en: 'Worktrees' } },
];
