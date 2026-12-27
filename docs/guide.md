# 使用手册

## Agent Skills

在开源版仓库根目录打开客户端。支持项目技能的 Codex 可用下列名称。若列表未刷新，重新打开项目，或指定链接中的文件让助手读取。技能不会随 Astro 一起在访客浏览器中运行。

Open the fork root in your agent client. Invoke a skill by name or point the agent to the linked file. Replace COLUMN/SLUG with the article ID, such as `harness/agent-runtime`. Commands below are local. None uploads the site.

| Skill | 用法示例 | Scope |
|---|---|---|
| [$blog-setup](../.agents/skills/blog-setup/SKILL.md) | 仅本地预览中英文首页，保留配置 | Set up a fresh fork or preview an existing site |
| [$blog-author](../.agents/skills/blog-author/SKILL.md) | 按我的原稿创建双语草稿，检查是否属于已有项目 | Draft a post, chapter or solution entry |
| [$blog-translate](../.agents/skills/blog-translate/SKILL.md) | 只更新英文版修改过的段落，核对标签 | Sync an existing translation and glossary |
| [$blog-seo](../.agents/skills/blog-seo/SKILL.md) | 检查文章规范地址、语言链接和全文导出 | Verify indexing and machine-readable exports |
| [$blog-audit](../.agents/skills/blog-audit/SKILL.md) | 检查双语阅读和搜索，报告问题，先不改文件 | Audit the build and browser behavior |
| [$blog-publish](../.agents/skills/blog-publish/SKILL.md) | 只做上线前检查，不改草稿状态，不部署 | Prepare a release or paired withdrawal |

### 单篇验收 / Article checks

Run `npm run check:article -- COLUMN/SLUG` on a completed source pair. This checks the files, paired status, glossary, series and solution metadata even in draft mode. A partial draft may still be saved. Review translation quality, dates and citations manually.

预检按当前栏目、系列骨架和解决方案 YAML 核对两版的栏目、章节编号、相关章节、评论键配对、项目 ID、标签和日期先后。全站编号冲突、评论键冲突和项目配置仍由正式构建检查。

构建在本机 `.astro/trayas-build.json` 保存文件校验值。全站检查和三个单篇产物模式都会核对 src、public、站点和 Astro 配置以及 dist。只改标题、缩短正文、覆盖输出文件或丢失记录，都需要重新运行 `npm run check`。撤稿检查包含两种语言的 llms.txt、llms-full.txt 和系列阅读页。只上传 dist，别上传 .astro。线上缓存需要另行确认。

Build checks compare local input and output fingerprints with the last build, including both AI indexes and full-text exports. If the record is missing or stale, rerun `npm run check` in the same checkout. Deploy only dist. Verify hosted caches separately.

源稿检查不改变文章状态。只有作者明确授权才修改两版 draft。下列模式读取 dist，先执行 `npm run check`，失败时不要使用旧产物。最后一个参数直接写模式名称，不加连字符。

| Command | Checks after a successful fresh build |
|---|---|
| `npm run check:article -- COLUMN/SLUG visible` | 核验两版网页、搜索、Sitemap、RSS、全文、语言链接和系列阅读页。Demo domains allowed. |
| `npm run check:article -- COLUMN/SLUG release` | 同上并拒绝默认 example.com。Review the actual domain and branding separately. |
| `npm run check:article -- COLUMN/SLUG withdrawn` | 两版保留原文件并设为草稿，复核公开输出已移除。Keep both source files and stable chapter IDs. |

运行 `npm run test:skills` 在 .astro 下创建临时副本，检查技能元数据、配置、双语草稿、错误标签、损坏的语言链接、过期构建和撤稿。脚本在结束时清理副本。This includes a build expected to reject mismatched related chapters and exercises the scripts used by all six skills. It does not call a model or verify automatic routing, prose quality or a live deployment.

## 首次配置

在 Fork 根目录执行 `npm ci` 后运行 `npm run setup`，英文界面使用 `node scripts/setup.mjs --en`。使用 nvm 时可先运行 `nvm use` 读取 .nvmrc。向导仅适用于默认配置，输入 y 确认后写入 site.config.mjs，使用文字站名，保留评论开关。取消不会更改配置。预览运行 `npm run dev`，检查运行 `npm run check`。向导不替换文章、分享图或图标，也不部署。

## 换成自己的站

- 使用 Node 22.22.1+ 的 22.x 版本。首次运行 npm ci。站点只支持部署在域名根目录。
- 在 site.config.mjs 设置 url（包含协议，无尾斜杠）、name、author、logo、zh、en。默认关闭评论，需要 Artalk 时部署自己的同源 /artalk/ 服务并启用 comments。评论服务不随仓库安装。
- 替换 public/brand、public/og、favicon 及触屏图标，检查中英文 About、Privacy、Contribute 和 RSS。Logo 留空会显示文字。静态分享图不会自动重绘。
- 栏目资料在 src/data/columns.ts。默认提供七个技术栏目。可直接改展示文案。调整栏目 ID 或数量须同步检查英文首页、结构化数据、导出文案及已有文章路径。
- 文章、教程和图片均为示例。正式发布前请替换为自己的内容，避免用示例署名或误导读者。

## 写作命令速查

| 操作 | 命令 |
| --- | --- |
| 查看配置帮助 | `node scripts/setup.mjs --help` |
| 列出当前栏目 | `node scripts/new.mjs --help` |
| 只检查路径和重名 | `node scripts/new.mjs harness my-note --dry-run` |
| 列出标签对照表 | `npm run tags` |
| 按任一语言查询 | `npm run tags -- loops` |

新草稿共用创建者电脑的本地日期。任一语言已有同名文件时，预览和创建都会停止。为方便跨平台协作，请避开 Windows 设备名。

## 发文与撤稿

npm run new -- compute my-note 会创建两个同名文件。用 YYYY-MM-DD 日期，slug 由小写英文、数字和连字符组成，最多 252 个字符，受系统路径长度限制。创建、单篇验收、构建检查和 MCP 共用 ID 规则。两版各自写标题、摘要、正文。先在 src/data/tag-pairs.json 中登记标签，英文使用对应译名。两版同时将 draft 改成 false 发布，撤稿改回 true。删除样稿也要成对删除。草稿只从生成页面排除，公开仓库里的源文件仍可见。

## 发布前检查文章与订阅

- 标题不能留空。可选的 `updated` 不能早于 `date`。
- 标签会成为目录名。避免 Windows 保留文件名、结尾句点、路径分隔符和 URL 特殊字符（包括 #、% 和 ?）。修改时同步更新标签表与对应文章。
- 双语草稿写入失败时，工具会尝试撤销本次新建的文件。若进程被强制中止，请先检查两个目录，再重试。
- 中英文 RSS 按文章地址解析相对链接与图片。若正文渲染失败，请根据报错中的文章 ID 检查 Markdown。
- 全文导出保留作者、更新日期以及可选的参考来源。中英文稿分别填写合适的标题和原始链接，例如

~~~yaml
updated: 2026-12-20
sources:
  - title: Astro 文档
    url: https://docs.astro.build/
~~~

检查 `dist/llms-full.txt`、`dist/en/llms-full.txt` 和两份 RSS。导出文件公开可读，引用链接中不要带私人信息。

## MCP 维护 / MCP maintenance

中英文的 `relatedChapters` 和 `solutions` 必须包含相同的成员，顺序可不同，不能重复。章节编号必须存在于系列大纲中。修改站点地址、栏目或系列大纲后，重新构建并重启 MCP。仅修改文章时重新构建即可。

Both translations must list the same distinct chapter and solution IDs, in any order. Chapter numbers must exist in the series outline. Rebuild and restart MCP after changing the site URL, columns or series outline. Content edits only require a rebuild.

按 [MCP 指南](mcp.md) 配置客户端。发布与撤稿检查覆盖 dist/mcp-index.json。线上若使用缓存，替换静态产物后需确认这个文件已更新。默认样稿没有解决方案，list_solutions 返回空列表是正常情况。

## Echo 本机预览 / Local preview

本地访客页可用 Echo 临时改写选词、连续追加批注并独立撤销。语音编辑每次用 Echo 或艾可开头，文字可直接输入。面板显示浏览器实际结果，多批操作可撤回本轮。见 [编辑与恢复](echo/patch-lab.md)。Local Echo reads the current view by default. Notes have separate IDs and can be undone independently. Start each voice edit with “Echo”. Public WebMCP still reads the source article.

先读 [本机后台手册](local-admin.md)，在开源版根目录运行 `python -B scripts/echo/preview.py`，为 admin 设置独立密码。打开[本地管理后台](http://127.0.0.1:48773/admin/#echo)填写密钥。[Echo 开发手册](echo/README.md) 说明如何试用真实页面、启用本地语音和可选的 DeepSeek 规划。仅本机预览，正常静态构建不加载助手。Local preview only. No model credentials are required for the preset actions.

## WebMCP 浏览器工具 / Browser tools

修改搜索、目录、语言切换或章节链接后，按[原生工具验收说明](webmcp.md)运行 `python -B scripts/test_starter.py`。The isolated site verifies all 14 tools in both languages even after you replace the sample articles. Publish `webmcp.json` with the site.

## 搜索回归测试

[BM25S 构建与验收](bm25s.md) · 每次发布请同步替换两种语言的 search-index.json、search-bm25.json 及根目录 mcp-index.json。

先运行 `npm run check`。可选的浏览器测试需要 Python 3、Playwright 和 Chromium。准备好环境后运行 `python scripts/test_search.py`。使用 Edge 时可将环境变量 BROWSER_CHANNEL 设为 msedge。

脚本通过本地临时端口提供 dist，使用模拟索引验证 5 组界面下的 23 个查询，覆盖输入法、结果高亮和键盘操作。真实文章能否搜到仍需核对自己的内容。

## 系列阅读器

示例包含一个系列，骨架位于 src/data/claude-code-series.ts。编号 00 已有样稿，01 可以使用以下字段。

~~~yaml
column: harness
series: claude-code
order: 1
commentKey: example-01
relatedChapters: [0]
~~~

两版使用同一编号与唯一评论键。生成 /series/claude-code/01/ 和英文对应地址。发布后保持编号稳定。可修改章节标题和分组。已发布的系列 ID 也属于永久链接，请保留。

## Multi-series

新增系列时新建 `src/data/series/field-notes.yaml`。文件名就是系列 ID。内置 Claude Code 的 15 章继续用原文件，不要重复登记。下例仅演示格式。

Create one YAML file per additional series. Its filename becomes the permanent ID. The built-in Claude Code outline stays in TypeScript.

```yaml
title: {zh: 工程笔记, en: Field Notes}
description: {zh: 从实践中学习工程设计, en: Learn engineering through hands-on projects.}
chapters:
  - order: 0
    title: {zh: 导读, en: Introduction}
  - order: 1
    title: {zh: 实践, en: Practice}
```

1. 大纲为公开计划，未发章节只显示计划标题，不要写内部草稿信息。整个系列暂不公开可设顶层 `draft: true`，此时不能发布关联文章。可选 `status: completed` 和双语 `tagline`。分组时用 `modules` 数组，各项含 `id`、双语 `title` 和可选双语 `description`，在章节用 `module` 引用。按模块顺序编号。
2. 双语文章共用 `series: field-notes`、`order: 0`、`commentKey: field-notes-00`。每个系列独立编号，评论键全站唯一。可同时关联多个解决方案。系列文章的 `relatedChapters` 只引用本系列，独立文章沿用内置系列。已有编号只补一对 Markdown，新增编号先补大纲。
3. 重启开发预览并重新构建。检查 `/series/`、`/series/field-notes/`、`/series/field-notes/00/` 和英文对应页。阅读器指回原文规范地址。导航桌面最多显示五条快捷入口，手机两条。完整列表通过目录访问。方案按行业排列，最后一篇关联文章撤稿后方案自动隐藏。
4. 运行 `npm run check`、`python -B scripts/check_readers.py` 及 `npm run check:article -- COLUMN/SLUG visible`。撤稿双语同设草稿后重建，最后一项改为 `withdrawn`。在干净示例仓库运行 `python -B scripts/test_series.py` 验证新增、撤稿和恢复，需 Beautiful Soup 4。该脚本使用临时目录。

Use identical series, order and commentKey values in both translations. Orders are unique within a series. Comment keys are unique across the site. Planned titles are public. Use a top-level draft flag to hide a whole new outline before publishing any posts. Restart the preview and MCP server after editing outlines. Rebuild both languages and check the directory, chapter links and canonical URLs. Run the starter regression above in a clean example checkout.

## 解决方案

参考 [项目样例](../src/data/solutions/README.md)。分类来自 src/data/solution-taxonomy.yaml。没有已发布关联文章时只显示空目录。

## 上线前

执行 npm run check 和 npm run preview。检查语言切换、键盘搜索、阅读器、RSS 和 /llms-full.txt。检查站点地图无重复章节 URL，确认没有 example.com。若需 GitHub Actions，可将 check.yml.example 复制到 .github/workflows/check.yml。

静态托管使用 npm run build 和 dist。若采用 GitHub Pages，请使用根域名或独立域名，项目子路径不受支持。托管商日志、评论及隐私说明由站主自行管理。


## Core workflow / 核心维护

[Shared core, private profiles and release checks / 统一核心、私有内容和版本验收](core-release.md)

## 动态栏目与本地预览

在 src/data/columns.ts 增减、改名或排序。中英简介分别填写 desc 和 descEn，保持 id 稳定以保留旧链接。首页、结构化数据与工具目录按配置生成。发布首篇双语文章后重新构建，空栏目自动开放。检查双语首页、webmcp.json 和 mcp-index.json，重启 MCP，刷新已打开的 Echo 页面。
