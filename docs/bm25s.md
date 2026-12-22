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

- **项目扩展 / Field weighting.** 标题、标签、简介和正文分别统计词频、文档频率和平均长度，权重依次为 4、2.5、1.5、1。The summary field joins distinct description and TLDR strings. Field scores are added before serialization, rounded to eight significant digits and stored once per term and document.
- **分词 / Tokenization.** NFKC、转小写、中文用 Intl.Segmenter 分词，拉丁字母与数字保留常见技术标识符，如 C++、C#、GPT-4、Node.js、tool_use。中文和英文独立建库。Segmentation can vary with ICU versions. Without Intl.Segmenter the tokenizer uses Han characters. No stemming, translation, synonyms or embedding model.
- **查询 / Query.** 按空格分组，每组都须命中。分词未命中的组在该文内检查连续原文，保留查询中的特殊符号。完整分词命中优先，再按分数和构建顺序排序。 Each whitespace group must match. For missing groups we scan normalized fields per document, including literal symbols. Full token matches rank first. This adds linear scanning work without enlarging the saved index.
- **正文 / Body.** 仅索引已发布文章。移除 Markdown 链接目标和部分格式符，保留代码文本及长文后半部分。公开仓库的草稿源文件仍然可见。Search uses normalized Markdown, not a rendered DOM or comment text.

## 构建与检查 / Build and checks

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
