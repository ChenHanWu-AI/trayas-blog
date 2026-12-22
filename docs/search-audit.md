# 双语检索优化对照

对照版本是本次改动前的双层检索工作区，未与线上单层检索比较。开源版和官网使用相同的评分与搜索客户端。评测在本地加载静态 Markdown，不运行第三方页面代码。

## 样本与结果

取 [Vue 英文](https://github.com/vuejs/docs/tree/main/src/guide)、[Vue 简中](https://github.com/vuejs-translations/docs-zh-cn/tree/main/src/guide) 和 [VitePress](https://github.com/vuejs/vitepress/tree/main/docs) 指南共 70 对，加入官网 2 对原文。每种语言 72 篇，中文 1156 块，英文 1240 块。新增的 VitePress 题按二级标题及其子节计分，Vue 题按标注标题计分。每题预先指定一个目标，配对翻译。带问号和去问号各跑一次。

| 指标 | Vue 开发 80 题，前 → 后 | VitePress 新增 40 题，前 → 后 |
|---|---|---|
| 去问号，正确文章第一 | 21 → 57 | 13 → 31 |
| 去问号，目标块前五 | 0 → 64 | 1 → 29 |
| 带问号，正确文章第一 | 64 → 60 | 31 → 31 |
| 带问号，目标块前五 | 64 → 67 | 30 → 29 |
| 带问号，首条主链接直达 | 48 → 48 | 24 → 23 |
| 带问号，首条任一小节入口可达 | 48 → 56 | 24 → 25 |
| 带问号，前五条内任一入口可达 | 54 → 71 | 28 → 29 |

另测 20 道库外问题，以非空结果代表可能的误报。带问号从 14 降为 2，不带问号从 0 升为 2。官网原有 57 道题的目标块前五从 56 降至 54，中文 MRR 从 0.836 升至 0.910，英文从 0.811 升至 0.841。问句词项太少或作者使用不同说法时仍会漏搜。无真实访客日志，少量样题不足以推断总体命中率。

## 取舍

保留 1600 字符软上限、等权 RRF 和每篇一次投票。开发集对比 25% 和 35% 最低覆盖、是否优先显示强匹配及两套虚词表。25% 对中文目标块前五没有改善，英文正确文章前五少一题。采用 35%，最少两个有效词，仅有一个时按一个计算。过滤后未达一半的结果标为部分匹配。每篇最多三个不同锚点。所有比较均为离线开发分析，最终代码仍须走站点发布检查。

## 复核

在仓库根目录运行 `npm run check`，再按[检索测试说明](bm25s.md)验证浏览器和 MCP。仓库内的回归测试用于核对功能。外部语料、逐题标注和官网专用评测脚本未随开源版分发，运行回归测试无法重建上表。

## English summary

We tested 144 documents across two languages. On 40 paired-language queries drawn from the VitePress guides, removing the question mark exposed a gap in the previous query parser. With the new parser and coverage filter, the target section appeared in the first five passage results for 29 of 40 unpunctuated queries, up from 1 of 40. For punctuated queries, the count fell from 30 to 29. The correct article ranked first on 31 of 40 punctuated queries in both versions.

Of 20 out-of-domain queries, 14 returned results before the change and 2 after it when punctuated. Without punctuation, the count rose from 0 to 2. These are offline examples written from the documents. They do not establish production accuracy or capacity at 1,000 posts. The repository ships functional regression tests. The external corpus and relevance judgments are separate.
