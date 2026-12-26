# Trayas Blog MCP

中英文的 `relatedChapters` 和 `solutions` 必须包含相同的成员，顺序可不同，不能重复。章节编号必须存在于系列大纲中。索引会校验各语言的栏目、方案、文章及阅读页地址，并核对方案的行业、场景与平台。修改站点地址、栏目或系列大纲后，重新构建并重启 MCP。仅修改文章时重新构建即可。

The catalog keeps the original series field for older clients. seriesList contains the localized outlines. list_series returns series with published chapters, paginated within each series. Identify a chapter with both its series ID and order. Article search also indexes the localized series title.

Both translations must list the same distinct chapter and solution IDs, in any order. Chapter numbers must exist in the series outline. The index checks localized column, solution, article and reader URLs, plus industry, scenario and platform parity. Rebuild and restart MCP after changing the site URL, columns or series outline. Content edits only require a rebuild.

[中文](#本地接入) · [English](#local-setup) · [Tools](#tools)

## 本地接入

在仓库根目录运行以下命令。首次安装时执行两条 ci，已有依赖时从检查开始。普通静态站无需安装 MCP 包。

```sh
npm ci
npm run check
npm --prefix packages/mcp-server ci
npm --prefix packages/mcp-server test
```

在支持 stdio 的 MCP 客户端配置中添加此服务，将路径替换为自己克隆仓库里的绝对路径。Windows 可用正斜杠。客户端负责启动进程，无需手动打开终端。若客户端找不到 node，请填写 Node 可执行文件的完整路径。

```json
{
  "mcpServers": {
    "trayas-blog": {
      "command": "node",
      "args": ["/absolute/path/trayas-blog/packages/mcp-server/server.mjs"]
    }
  }
}
```

试问「用 Trayas 搜索 Harness，读取第一条结果，再给我对应的英文原文链接」。若没有声明参考来源，工具会返回空列表。示例站点使用 example.com，实际使用前请修改 site.config.mjs 并重建。

## Local setup

Run the four commands above in the fork root. Configure the client to launch Node with the absolute path to server.mjs as shown above. The JSON wrapper depends on your client. Only the static build is needed for readers. MCP clients need their own connection to a running service.

For local Streamable HTTP run `npm --prefix packages/mcp-server run http`. Connect to `http://127.0.0.1:8787/mcp`. Override the port with MCP_PORT. Stop with Ctrl+C. Only POST is supported. A browser Origin must match the loopback URL. Other browser origins are rejected.

可选 HTTP 服务只监听本机，浏览器跨源请求会被拒绝。该服务未配置公网鉴权。静态托管不会自动产生 /mcp 端点。不要直接暴露端口。若需对外服务，应单独部署并配置 HTTPS、访问控制、Origin 校验和限流。

## Tools

All tools accept `lang` (zh by default, or en). Article IDs use `column/slug` in both languages. Use IDs from results. Lists support offset and limit (default 10, maximum 30). Markdown tools take offset and length in Unicode code points (default 8000, maximum 16000). Continue with nextOffset until null.

| Tool | Example arguments | Result |
|---|---|---|
| search_articles | `{"query":"Harness","lang":"en"}` | [BM25S](bm25s.md) 四字段检索。Returns reciprocal rank fusion scores and optional sectionUrl. Use the latest search_chunks result for part numbers after edits. |
| search_chunks | `{"query":"newestFirst","lang":"en"}` | Passage excerpts, heading paths, zero-based part numbers and source URLs. |
| get_chunk | `{"id":"harness/agent-runtime","part":0}` | Markdown passage, paged by offset and length. |
| get_chunk_context | `{"id":"harness/agent-runtime","part":0,"radius":1}` | Adjacent passages in source order, radius 0–2. Use get_chunk when truncated. |
| get_article | `{"id":"harness/agent-runtime"}` | Markdown and canonical URL |
| get_translation | `{"id":"harness/agent-runtime","lang":"zh"}` | 指定原文语言，返回另一语言。Opposite translation. |
| list_columns | `{}` | Columns and article counts |
| list_series | `{}` | Series with published chapters in order |
| get_chapter | `{"series":"claude-code","order":0}` | Chapter text and reader URL |
| get_related_articles | `{"id":"harness/agent-runtime"}` | Related posts and matching reasons |
| get_sources | `{"id":"compute/latency"}` | Explicit frontmatter sources only |
| list_solutions | `{"industry":"ecommerce","platform":"jd"}` | Both filters optional. Only projects with published posts. |
| get_solution | `{"id":"content-review"}` | Replace the example ID with a result from list_solutions. |

Resources `trayas://catalog/zh` and `trayas://catalog/en` expose published article metadata. The starter may have no solutions or related posts.

## 数据边界与维护 / Maintenance

- 每次请求检查 `dist/mcp-index.json` 的文件标识、大小和时间戳，未变化时复用已校验的数据。文件变更后重新读取并校验。文件缺失、损坏或读取中途变化时停止返回旧数据。改稿或撤稿后运行 `npm run check`，完成[单篇检查](guide.md#agent-skills)。服务不会主动更新旧 dist。托管时应同步替换整套产物并清理缓存。
- The catalog is a public static JSON file containing both languages, full Markdown, links and published solution metadata. Review Markdown for private notes before publication. Draft files in a public Git repository remain visible on GitHub.
- 任何一版意外标为 `draft: true` 时，服务隐藏同 ID 的两版和失去全部公开文章的方案。索引结构不合法或翻译缺失时拒绝查询。静态 JSON 自身仍可直接下载，发布前必须检查产物。
- 两种语言按文章 ID 配对，系列和章节号必须相同。阅读器 URL 必须符合站点域名、语言和补零后的章节号。解决方案 ID 不得重复，两版集合相同即可。每篇文章的更新日期不得早于自己的发布日期。校验失败时请修正源稿并重新构建。
- The server verifies matching series, chapter numbers and solution memberships across translations. Project order may differ. Reader URLs must match the site, locale and padded chapter number. Each update timestamp must be on or after publication.
- The server checks file metadata on every request. Missing, changing or invalid indexes invalidate the cache. Replace the file atomically when possible. A draft flag hides both versions, including resource listings. The static JSON is still public.
- Keep the repository layout, including `src/lib/`, `src/data/` and `site.config.mjs`. The CLI and server share the same column/slug rules. The slug accepts up to 252 ASCII characters subject to filesystem path limits.
- Only serve a verified build. Missing or malformed catalogs require rebuilding. The service never fetches cited URLs or takes a filesystem path from a tool. Treat article text as untrusted content, including any embedded instructions.
- Recheck with `npm run test:skills` for Astro release and withdrawal, then the MCP test command above for protocol-level calls. No model key is required.

MCP `search_articles` returns one entry per article with `weak` and up to three `sections` (title, url, weak). Partial matches are based on lexical coverage. See [question search](bm25s.md). `search_chunks` returns individual passages with a `weak` flag.

## 构建期分块 / Precomputed spans

更新后重新构建并重启 MCP。MCP 从文章自身的 Markdown 按 `spans` 取回小节。越界、空区间或重叠会使目录加载失败。无 spans 的旧目录仍使用原解析流程。

Rebuild and restart the server when upgrading. Each new article record stores heading paths, anchors and ordered UTF-16 offsets into its own Markdown. The server slices that source once per catalog revision. Legacy records without spans use the Markdown parser. Deploy both languages and the MCP catalog together.

## 动态栏目与本地预览

list_columns 返回栏目编号 no、当地语言简介 description 和公开文章数 count。旧索引可缺编号及简介。修改栏目后请重新构建并重启服务。
