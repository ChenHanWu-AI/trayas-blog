# Releases / 版本记录

## Unreleased / 待发布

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
