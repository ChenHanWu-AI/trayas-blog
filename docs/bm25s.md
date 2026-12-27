# BM25S · 双语稀疏检索 / Bilingual lexical search

在中文示例中搜索 `补丁 Ｈａｒｎｅｓｓ`，在英文示例中搜索 `patch Harness`。词可以分布在不同位置。按 Ctrl / ⌘ + K、调用 WebMCP 的 `open_search` 或调用 MCP 的 `search_articles` 都能查询文章。选择同一语言再比较。

Try `patch Harness` on the English starter. The search dialog and WebMCP share their results. MCP searches the same article postings with an optional column filter and pagination. The browser shows the first 20 results, with solutions after articles. MCP exposes solutions separately through `list_solutions`.

## 算法 / Algorithm

复现 [BM25S 论文](https://arxiv.org/abs/2407.03618) 的预计算稀疏评分思路。采用论文的 Lucene 风格公式，构建时计算词对文档的贡献，按词保存非零的文档序号与得分。没有引入 Python、向量库或模型。这里只实现一个变体，未复现论文性能基准或其余变体。

This is an independent JavaScript implementation of eager sparse scoring, shared with the TypeScript frontend. It uses a term dictionary with flat alternating document ordinals and scores. It does not depend on the [Python implementation](https://github.com/xhluca/bm25s). No speedup claim is made.

~~~text
idf = ln(1 + (N - df + 0.5) / (df + 0.5))
score = idf × tf / (tf + 1.2 × (0.25 + 0.75 × length / averageLength))
~~~

- **项目扩展 / Field weighting.** 标题、标签、简介、正文和公开路径末段分别统计词频、文档频率和平均长度，权重依次为 4、2.5、1.5、1、0.5。Slug identifiers are indexed whole and split at hyphens and underscores. The summary field joins distinct description and TLDR strings. Field scores are added before serialization, rounded to eight significant digits and stored once per term and document.
- **分词 / Tokenization.** NFKC、转小写、中文用 Intl.Segmenter 分词，拉丁字母与数字保留常见技术标识符，如 C++、C#、GPT-4、Node.js、tool_use。中文和英文独立建库。Segmentation can vary with ICU versions. Without Intl.Segmenter the tokenizer uses Han characters. No stemming, translation, synonyms or embedding model.
- **普通关键词 / Keywords.** 按空格分组，每组都须命中。分词未命中的组在该文内检查连续原文，保留查询中的特殊符号。完整分词命中优先，再按分数和构建顺序排序。 Each whitespace group must match. For missing groups we scan normalized fields per document, including literal symbols. Full token matches rank first. This adds linear scanning work without enlarging the saved index.
- **正文 / Body.** 仅索引已发布文章。移除 Markdown 链接目标和部分格式符，保留代码文本及长文后半部分。公开仓库的草稿源文件仍然可见。Search uses normalized Markdown, not a rendered DOM or comment text.

## 构建与检查 / Build and checks

检索结果中的 `chunk` 只保证 `text`、`anchor`、`path`。原始 Markdown 的 `start/end` 与展示正文中的 `from/to` 分别指向不同文本。渲染链接用锚点，取原文位置时使用原始分块。类型约束由 `scripts/test_search_types.ts` 校验，混合分块回归位于 `scripts/test_bm25s.mjs`。

`src/lib/bm25s.mjs` 是算法入口。`src/lib/search-data.ts` 构建中英文的 `search-index.json` 和 `search-bm25.json`。发布时连同 `mcp-index.json` 一起更新。浏览器只在首次搜索时请求当前语言的两份文件。MCP 从已校验的文章目录恢复输入，不向客户端暴露检索矩阵。撤稿后完整构建并刷新静态缓存。

The saved checksum covers the ordered input fields and scores. If the optional score file is missing, invalid or stale, the client rebuilds postings from current rows in memory. Browsers without Web Crypto do the same. This is a consistency check, not authentication. A broken primary catalog still fails closed. Reload an open tab after publishing. Index size grows with vocabulary and article length.

~~~sh
npm run check
npm run test:search
npm --prefix packages/mcp-server ci
npm --prefix packages/mcp-server test
python scripts/test_search.py
python scripts/test_webmcp.py
~~~

`npm run check` 包含独立公式对照、分词、排序、限域、旧索引和双语产物测试。浏览器环境要求见 [WebMCP](webmcp.md)。The MCP integration suite checks real HTTP ranking against browser input and exercises reloads and withdrawals over stdio.

## Passage retrieval / 小节检索

按 Markdown 标题继承路径，以 1600 个 UTF-16 代码单元为软上限。代码、列表、表格和超长段落整体保留。跳转使用 Astro 渲染的标题 ID，同一小节内的多个块共享锚点。开头无标题时回到文章。普通关键词保持全部匹配。识别到的普通多词问句去除常见虚词，再按命中词累加 BM25 分数。特殊符号仍按字面匹配。文章和段落各自排序，每篇文章以排名最高的块参与融合。两路分别按 1/(60 + 名次) 投票再相加。缺席的一路贡献为零。

Both lists use independent BM25S scores. Reciprocal rank fusion (k=60) combines ranks after collapsing passages by parent. The first matching passage supplies the fragment unless the query matches the article title or tags. Zero-based part numbers may change after edits. The extra text and postings increase download size. No LLM, semantic keys or vector service is used. Inspired by [header-led retrieval](https://arxiv.org/abs/2603.23533), this implements a lexical baseline only.

## 问句与小节结果

试试输入“如何管理权限”或 “How do I manage permissions”，问号可省略。常见疑问词或末尾问号触发问句评分。普通关键词仍要求每组命中，C++ 和 C# 保留运算符。问句去除虚词并去重，只有一个有效词时要求命中它，其余至少命中两个且达到 35%（向上取整）。低于一半的保留项标记为“部分匹配”，优先展示覆盖充分的结果。该标记只表示词项覆盖程度。

每篇文章只计一次，最多列出三个不同标题的链接。同一标题下的多个块共享链接。标题或标签命中时保留原文入口。上下键遍历链接，Enter 打开，Esc 关闭。在同页选择小节后，搜索框应关闭，正文恢复交互。若需核对修改，运行 `node --test scripts/test_bm25s.mjs` 并分别检查带问号和不带问号的查询、无关问题及重复锚点。

## Questions and passage links

Common question words work with or without a trailing question mark. Keyword queries still require all groups. After removing stop words and duplicates, a question needs at least 35% coverage rounded up and at least two matching terms, capped at the number of terms. Results below 50% coverage are marked Partial match. Each article has one vote per ranking list and up to three distinct heading links. Arrow keys traverse links. Selecting a heading on the current page closes search.

## 紧凑索引 / Compact passages

公开正文中能逐字定位的块使用 `from` 和 `to`，按 JavaScript UTF-16 下标切片，左闭右开。无法逐字匹配的 Markdown 块保留 `text`。直接读取 JSON 的工具应先调用 `unpackRows`。浏览器按语言首次搜索时重新验证缓存，部署时同步替换脚本和索引，已打开的旧页面需要刷新。

Use `unpackRows` from `src/lib/chunks.mjs` before ranking raw search rows. It accepts inline Markdown and compact ranges. Publish the browser bundle and indexes together and reload old tabs. Size savings depend on the proportion of plain text.
