# Trayas Blog

Keep article, translation and catalog checks in `src/lib/content-rules.mjs`. 中英文的 `relatedChapters` 和 `solutions` 必须包含相同的成员，顺序可不同，不能重复。章节编号必须存在于系列大纲中。修改站点地址、栏目或系列大纲后，重新构建并重启 MCP。仅修改文章时重新构建即可。

For browser tools read [docs/webmcp.md](docs/webmcp.md). Keep navigation scoped to published routes in webmcp.json. Keep body markers around Markdown only. Run `python -B scripts/test_starter.py` with a compatible browser to verify all 14 tools and Echo against isolated examples. Use `python -B scripts/check_readers.py` on the current build to check actual chapters.

For MCP changes read [docs/mcp.md](docs/mcp.md). Keep the service optional and read-only. Preserve src/lib/article-id.mjs and update packages/mcp-server/schema.mjs and the client tests when changing the catalog format. Never fall back to cached data on read or validation failure. Rebuild with npm run check, run npm run test:skills and use npm --prefix packages/mcp-server ci followed by npm --prefix packages/mcp-server test. Verify /mcp-index.json contains published pairs only. Never expose a local listener publicly.

Use the repository skills in [.agents/skills](.agents/skills) when applicable. If the client does not discover them, read the relevant SKILL.md directly. Match setup → blog-setup, new content → blog-author, translation → blog-translate, indexing → blog-seo, regression review → blog-audit, release preparation → blog-publish. Run commands from the repository root. Replace COLUMN/SLUG with the article ID, without a locale prefix or .md.

Run `npm run check:article -- COLUMN/SLUG` on filled pairs, including drafts. For public output first run `npm run check`, then append the positional mode `visible`, `release` or `withdrawn` to the article check. See [the guide](docs/guide.md#agent-skills). After skill or workflow changes run `npm run test:skills` to verify an isolated publication and withdrawal. These checks do not grant permission to publish.

Check draft dates, chapter numbers and solution IDs before switching either draft flag. The local build record in .astro covers src, public, site.config.mjs, astro.config.mjs and dist. Rebuild after changes. Never edit the record or dist to clear failures. Keep .astro out of Git and hosting uploads.

Read [BM25S](docs/bm25s.md) when changing retrieval. Keep both language indexes, the browser and MCP aligned. Test with npm run check and npm --prefix packages/mcp-server test.

After search changes, run `python scripts/test_search.py` on the latest dist with Playwright. See docs/guide.md for browser setup. Check both full-text exports when changing sources or publication dates.

Use the author's language. Read site.config.mjs, docs/guide.md and the example posts first. Never request production credentials or publish without approval.

For a local demo, skip setup, bind the dev server to 127.0.0.1, and verify both / and /en/ on the actual port. Keep the server running for the user. Never expose it publicly for a local preview.

For a fresh Fork, offer `npm run setup` or `node scripts/setup.mjs --en` after npm ci. Keep existing settings on configured sites. Run `npm run check` before publishing.

1. Check available columns with `node scripts/new.mjs --help` and tags with `npm run tags`. Preview paths with `node scripts/new.mjs harness slug --dry-run`. For a new post, run npm run new -- harness slug. Keep the Chinese and English paths paired. Verify the date and author. Do not overwrite existing files.
2. Preserve the supplied facts. Translate naturally. Suggest an independent summary in each language. Map tags through src/data/tag-pairs.json. Never invent sources.
3. Keep draft true until approved. Published posts are exported in full to RSS and llms-full.txt. Do not commit confidential drafts to public repositories.
4. Read docs/guide.md#multi-series for additional outlines. Run python -B scripts/test_series.py in the starter after catalog changes. For chapters, match series, order and commentKey in both versions. Never change an existing public slug or chapter number casually.
5. Run npm run check. Inspect the generated homepage, search, canonical, hreflang and both feeds. State which tests actually ran. Deployment is a separate action.

示例请求：根据我给的笔记建立双语草稿，沿用标签对照表，检查 SEO、RSS 和 AI 全文导出，未经确认不要发布。

For performance changes, see [capacity measurements](docs/capacity-test.md). Verify both language indexes via unpackRows, compare MCP passages with the raw Markdown, and test same-date navigation. Deploy generated indexes and browser bundles together and restart MCP after a catalog format change.

## Local administration

Read [docs/local-admin.md](docs/local-admin.md) before editing the dashboard. Keep Echo settings administrator-only and the assistant on visitor pages only. Test against disposable data. Do not deploy the development server.


## Core workflow / 核心维护

修改代码先看 [工程质量基线](docs/quality.md)。在开源仓库根目录执行 `npm ci` 和 `npm run quality`，再运行 `npm run check`。质量检查包含 tsc、Astro 模板、格式与命名。构建验证实际内容与检索。不要让固定场景测试依赖作者文章、评论键或已发布篇数。保留协议字段和文章标识，格式化单独提交。改动检查或工作流时同步更新 `docs/core-release.md` 与贡献指南。

[Shared core, private profiles and release checks / 统一核心、私有内容和版本验收](docs/core-release.md)

Read this before any site migration. Do not change origin or publish from a dirty tree. Keep private data outside Git. Run npm run guard and npm run test:admin after npm run check. Obtain separate approval before publishing or deploying.

## 动态栏目与本地预览

栏目统一在 src/data/columns.ts 维护，保持 id 稳定，填写 no、name、en、desc、descEn 及原有字段。不要在页面、提示词或测试另列固定栏目。修改后运行 npm run check 及双语 WebMCP 和 MCP 测试。

## Echo 本机编辑

本地可靠性检查见 [操作与回归](docs/echo/editing.md)。修改请求链路或工具语义时，运行 python -B scripts/echo/ 下的 test_transport.py、test_policy.py、test_model.py、test_roundtrip.py 和 test_delivery.py。最后一项需要本地预览。系统提示词和工具定义只在 scripts/echo/prompts.py 与 tools.json 修改，浏览器不得携带。模型撤销 last 或 turn 必须带已核实的 changeId。不要记录请求内容或凭据。

编辑、撤销与上下文的语义与回归见 docs/echo/editing.md。当前呈现与作者原文分开读取。追加批注必须保留已修改文字及其他批注，独立撤销不可拆开同批目标。测试包含视口变化、断网恢复、跨轮次回滚和窄屏实际列数。公共 WebMCP 不接受 Echo 私有参数。
局部编辑保留用户选区边界。使用 src/lib/echo/context.ts 管理历史，摘要不携带权限。改压缩时运行 test_run_facts.mjs 与中英文 test_editing.py，分别记录普通路径和强制压缩路径。

每句语音编辑需以 Echo 或艾可开头，文字提交保留直接编辑。工具清单和执行层必须同时校验。排队、取消和跨文档导航不可转移授权。具体边界与模拟回归见 `docs/echo/editing.md`。

正文框选以浏览器提供的精确范围为准。定位和重绘规则见 `docs/echo/editing.md`。维护 `src/lib/echo/ranges.ts` 时，回归同词多次出现、跨行内节点、延迟转写、主动换选、临时版本追问与恢复。范围失效不能退回到整段修改。

修改前读 docs/echo/editing.md 和 docs/quality.md。edit_view 只在本机 Echo 的私有工具列表注册，公开 WebMCP 仍为 14 项。使用页面真实目标和范围校验，保留原文读取、整批回滚和断网可用的恢复控件。先保存执行事实再通知界面，禁止从显示标签反推执行结果。用 `python -B scripts/test_starter.py` 验证隔离样稿和模拟响应，真模型测试须按用户授权限制次数。

后台模板维护见 docs/local-admin.md。本地专属控件和脚本必须一并隔离，改模板后同时验证本地后台与 `python -B scripts/echo/test_production.py --browser`。
