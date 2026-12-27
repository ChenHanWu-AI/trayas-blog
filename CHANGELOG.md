# Trayas Blog · Releases

## Echo R4 · Voice setup

[R4 模型与许可 / Model and license](https://github.com/ChenHanWu-AI/trayas-blog/releases/tag/echo-r4-v1) · [安装说明 / Installation](docs/echo/README.md#voice-setup)

在 main 分支运行 `npm run echo:setup` 安装本地 R4 和 SenseVoice，再运行 `npm run echo:start`。静态博客仍可独立使用。Use Python 3.11 for the voice installer. Add `-- --hotwords` to the setup command for optional Fun-ASR Nano support.

## Unreleased · Echo architecture

- **信任边界** · 系统提示词和工具定义移到本机服务，页面只提交模式、工具名和对话记录。伪造的系统消息、工具定义和越权工具会被拒绝。
- **模型连接** · 后台可改用 OpenAI 或其他兼容接口，默认仍为 DeepSeek。更换地址须重新填写密钥，密钥不回显、不写入磁盘。见 [说明](docs/local-admin.md#echo-模型连接)。
- **第三阶段冻结** · 页面与 Echo 服务须一起更新并刷新。旧后台只提交密钥的保存请求已停用。[900 次文字对照](docs/echo/stage3-regression.md#live) · [遗留问题](docs/echo/stage3-issues.md)
- **Trust boundary** · The local service now owns instructions and tool definitions. The page sends a mode, tool names and conversation records.
- **Model connection** · Administrators can select OpenAI or another compatible endpoint. DeepSeek remains the default. Update the page and service together. Legacy key-only saves are rejected. [Stage 3 results](docs/echo/stage3-regression.md#live)

<a id="echo-reliability"></a>

## main · Echo reliability and engineering checks

**连续修改，更容易确认哪一步生效了。** 假设你先让 Echo 把字号调到 19px，再调到 23px。第二次的编辑请求如果损坏，页面会保持 19px。此时模型尝试撤销失败的那一步，也不会误撤第一次修改。你仍然可以用面板按钮手动恢复。

**Echo keeps your last successful edit.** If you change the font size to 19px and the next request for 23px is malformed, the page stays at 19px. Echo prevents an automatic undo from removing the earlier change. You can still undo it manually.

### 读者与站长 / For readers and site owners

| 范围 | 变化 | What changed |
| --- | --- | --- |
| 编辑与撤销 · Edits | 工具调用先校验编号、类型和参数。文字与样式一同提交，样式无效时整批回滚。 | Echo checks each call before dispatch. Text and styling changes succeed or roll back together. |
| 回执与显示 · Feedback | 已确认的操作独立保存回执。后续回复断线或回答区域重建时，仍能看到结果。按 Esc 关闭从 Echo 打开的搜索框后，焦点回到原输入框。 | Verified actions remain visible if the final reply drops or the answer area is rebuilt. Closing search returns focus to the input that opened it. |
| 导航与记忆 · Context | 跨页续接标记必须为布尔值。压缩回复格式错误时保留原对话，当前请求使用能容纳的近期记录。 | Invalid continuation flags stop navigation. A malformed summary leaves the original history intact and the request uses the recent turns that fit. |
| 管理后台 · Admin | 修复生产后台加载时绑定本地热词表单导致的脚本异常。本地仍可管理模型和热词，生产适配器保留统计、评论和报表。 | The production dashboard no longer tries to bind local-only controls. Model and vocabulary settings stay in local preview. Statistics, comments and reports remain available through the production adapter. |

### 开发与升级 / For maintainers

- **工程检查** · 新增 `npm run quality`，在 CI 中执行严格 TypeScript、Astro 模板检查、Biome 排版与命名检查。修复类型错误，明确原文与压缩搜索结果共有的字段。
- **Regression tests** · CI now checks TypeScript, Astro templates and Biome conventions. Browser tests use isolated bilingual fixtures so you can replace the sample posts. Reader checks still run against your own build. Search types distinguish fields shared by full and compact results.
- **升级** · 保留自己的文章、资源和 `site.config.mjs` 配置。合并后用 Node 22 运行 `npm ci`、`npm run quality`、`npm run check` 和 `npm run guard`。如使用生产后台，模板与适配器应一起更新。
- **Upgrade** · Keep your content, assets and site settings. After merging, use Node 22 to run the four commands above. Update the admin template and adapter together if you use them. Static hosting still needs only `dist/`.

### 本地验证 / Local verification

| 检查 / Check | 结果 / Result |
| --- | --- |
| 示例站点 / Example site | 45 pages built · 24 sitemap URLs |
| 检索 / Search | 20 unit tests · 115 browser cases |
| Echo | 11 state and context tests · 9 browser boundary tests |
| WebMCP / MCP | 14 browser tools in both languages on desktop and mobile · HTTP and stdio integration tests |
| 模型输入 / Model inputs | 14 matching records across six synthetic scenarios, comparing system and tool fingerprints, message roles and top-level input fields |

本轮使用模拟回复和固定转写。既有模型基准成绩未更新。These checks used simulated replies and fixed transcripts. They do not measure live model accuracy or speech recognition.

[工程验收 / Engineering checks](docs/quality.md) · [Echo 回归 / Echo tests](docs/echo/editing.md) · [后台 / Dashboard](docs/local-admin.md) · [完整命令 / Verification commands](docs/core-release.md)

## v2.0.0 — Echo

**A bilingual static blog with an optional reading agent.** Select a passage, ask a follow-up, make a temporary edit and undo it. The static site still runs without a model or database.

- **阅读** · 文章与章节共用 Markdown，栏目、系列和解决方案从内容生成。Echo 可读取已发布章节数与双语路径。
- **交互** · 文字和可选本地语音共用工具循环。临时修改、撤销与执行回执在浏览器内工作。
- **后台** · 本地统计、爬虫报告、评论管理和 Echo 配置。开源版入口为 `/admin/`，静态构建不包含后台。
- **检索** · 浏览器、MCP 和 WebMCP 使用共享双语检索数据。目录状态、搜索和阅读器分别验收。

[Architecture](docs/architecture.md) · [150 scenarios and five comparisons](docs/benchmarks/README.md) · [Local admin](docs/local-admin.md)

### Upgrade from v1 / 升级

1. Back up posts, assets and configuration. Merge in a test branch. Keep your domain and author settings in [site.config.mjs](site.config.mjs).
2. 核对双语标签、系列编号和文章关联。新检出执行 `npm ci`、`npm run check`、`npm run guard`。使用 MCP 时还需执行 `npm --prefix packages/mcp-server ci` 并重启服务。
3. Publish only `dist/` at the domain root. Echo is opt-in. Initialize the local dashboard immediately on a trusted machine. Do not expose preview ports.
4. 保留上一版静态产物，出现问题时重新发布该产物。测试旧代码请使用独立目录，避免覆盖新稿。

### Engineering milestones

| Stage | Shipped work | Evidence |
|---|---|---|
| Speech & routing | Browser probes, local recognition, deduplication | [Routing](docs/echo/routing/README.md) |
| G2–G4 | Navigation, page facts, tool feedback | [Experiments](docs/echo/G4.md) |
| S0–S5 | Scope, selection, edits, undo, context | [Patch lab](docs/echo/editing.md) |
| Reliability | Transport diagnostics, confirmed effects, revision IDs, output budgets and bounded correction | [Browser tests](scripts/echo/test_delivery.py) |
| Catalog | Published counts, language pairs and retrieval | [Matched results](docs/benchmarks/pairs.csv) |

### Earlier changes since v1.0.0 / 1.x 增量记录


- 复用构建期栏目导航与知识块，固定同日文章顺序，压缩重复正文。MCP uses precomputed passage offsets. Rebuild and restart MCP after upgrading. [Capacity measurements](docs/capacity-test.md).

- 无问号问句、部分匹配标记和多小节跳转。Search now detects common questions, filters weak matches and links up to three sections per article.

- 双语小节检索、排名融合和三个只读 MCP 工具。Bilingual section links, rank fusion and three passage tools.

- 修复中文跨分词漏搜和特殊符号被忽略的问题。Exact hits no longer hide substring matches in other articles.

- 新增中英文 BM25S 稀疏评分与长文检索。Site search, WebMCP and MCP now share bilingual BM25 scoring.

- WebMCP 新增 8 个工具，支持导航、打开已发布文章、查询目录、读取正文和追溯来源。系列页内的章节最多提供 14 个工具。
- Eight new browser tools add directory navigation, published article opening, body and section reading, and source lookup.

- 修复重复跳转后目录未刷新、调整窗口高度后小节偏移，以及中文锚点编码大小写影响定位的问题。三项均新增浏览器回归用例。
- Fixed stale TOC links after repeat jumps, section drift on viewport resize and case-sensitive matching of percent-encoded anchors. Added native browser coverage for all three.

- 修复双语往返时页底小节错位。新增真实浏览器回归测试，核对译文和原文的实际阅读位置。
- Fixed section drift near the bottom of translated pages. Native browser tests now check the reading context in both directions.

- 新增六个实验性 WebMCP 工具及双语浏览器测试。Six experimental WebMCP tools expose search, reading context and bilingual navigation in compatible browsers.

- 统一单篇预检、构建及 MCP 的双语关联校验，拦截错误索引地址、无效章节和方案分类错配。
- Preflight, builds and MCP now share translation rules. Catalog checks reject incorrect URLs, unknown chapters and mismatched solution taxonomy.

- MCP 拒绝章节配对错误、阅读器地址错误、日期倒置或解决方案关联不一致的索引。
- MCP now rejects mismatched chapters, incorrect reader URLs, reversed dates and inconsistent solution links.

- MCP 增加双语草稿隔离、索引结构校验和按文件变化更新的缓存。统一文章 ID 规则。
- MCP validates the catalog, hides draft pairs, shares article ID rules and invalidates cached data on file changes or errors.

- 新增可选的只读 MCP Server、10 个工具和中英文目录。发布与撤稿检查覆盖公开索引。
- Added an optional read-only MCP server, ten tools and bilingual resources. Release and withdrawal checks cover the public catalog.

- 新增六个仓库级 Agent Skills、双语草稿预检和独立工作流测试。发布与撤稿校验现覆盖旧构建、单篇页面和双语 AI 导出。
- Added six repository skills, draft pair validation and isolated workflow tests. Release checks now reject stale builds and verify both language versions and AI exports.

- 修复双语 RSS 相对链接和搜索高亮。全文导出保留参考来源和更新日期。初始化和写稿工具增加覆盖保护。
- Fixed RSS links, improved keyboard search and preserved citations and update dates in full-text exports. Check existing tag names and revision dates against the new validation rules before upgrading.

- 首次配置向导、双语 README 页头和克隆说明。向导测试已加入 npm run check。
- Added a bilingual setup wizard, restored the README header and documented cloning a Fork.

## v1.0.0 · First public release

- 基于 Astro 5 的中英双语博客，支持键盘搜索、标签、分页和项目知识库。
- 一份 Markdown 提供文章和系列两种视图。移动端使用抽屉导航。
- 自动生成搜索元数据、双语 RSS、站点地图及 AI 可读全文。
- 提供双语建稿命令、构建检查、AI 维护说明和部署指南。

This first release packages bilingual publishing, local search, a documentation-style reader, SEO metadata and Markdown exports. See the [deployment guide](docs/deploy.md) for hosting details.

## Roadmap / 后续计划

These are proposals, not shipped features.

- Simplify replacing the example series and seven categories. 简化更换系列和栏目的步骤。
- Explore automatic social card generation. 评估按文章自动生成分享图。
- Add more browser regression examples for contributors. 增加可复用的浏览器回归用例。
