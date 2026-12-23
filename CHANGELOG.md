# Releases / 版本记录

## Unreleased / 待发布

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
