# 使用手册

## 首次配置

在 Fork 根目录执行 `npm ci` 后运行 `npm run setup`，英文界面使用 `npm run setup -- --en`。使用 nvm 时可先运行 `nvm use` 读取 .nvmrc。向导仅适用于默认配置，输入 y 确认后写入 site.config.mjs，使用文字站名，保留评论开关。取消不会更改配置。预览运行 `npm run dev`，检查运行 `npm run check`。向导不替换文章、分享图或图标，也不部署。

## 换成自己的站

- 使用 Node 22.22.1+ 的 22.x 版本。首次运行 npm ci。站点只支持部署在域名根目录。
- 在 site.config.mjs 设置 url（包含协议，无尾斜杠）、name、author、logo、zh、en。默认关闭评论，需要 Artalk 时部署自己的同源 /artalk/ 服务并启用 comments。评论服务不随仓库安装。
- 替换 public/brand、public/og、favicon 及触屏图标，检查中英文 About、Privacy、Contribute 和 RSS。Logo 留空会显示文字。静态分享图不会自动重绘。
- 栏目资料在 src/data/columns.ts。默认提供七个技术栏目。可直接改展示文案。调整栏目 ID 或数量须同步检查英文首页、结构化数据、导出文案及已有文章路径。
- 文章、教程和图片均为示例。正式发布前请替换为自己的内容，避免用示例署名或误导读者。

## 写作命令速查

| 操作 | 命令 |
| --- | --- |
| 查看配置帮助 | `npm run setup -- --help` |
| 列出当前栏目 | `npm run new -- --help` |
| 只检查路径和重名 | `npm run new -- harness my-note --dry-run` |
| 列出标签对照表 | `npm run tags` |
| 按任一语言查询 | `npm run tags -- loops` |

新草稿共用创建者电脑的本地日期。任一语言已有同名文件时，预览和创建都会停止。为方便跨平台协作，请避开 Windows 设备名。

## 发文与撤稿

npm run new -- compute my-note 会创建两个同名文件。用 YYYY-MM-DD 日期，slug 由小写英文、数字和连字符组成。两版各自写标题、摘要、正文。先在 src/data/tag-pairs.json 中登记标签，英文使用对应译名。两版同时将 draft 改成 false 发布，撤稿改回 true。删除样稿也要成对删除。草稿只从生成页面排除，公开仓库里的源文件仍可见。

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

## 搜索回归测试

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

两版使用同一编号与唯一评论键。生成 /series/claude-code/01/ 和英文对应地址。发布后保持编号稳定。可修改章节标题和分组。更换系列 slug 需要同时更改路由和导航，本版本没有通用多系列管理器。

## 解决方案

参考 [项目样例](../src/data/solutions/README.md)。分类来自 src/data/solution-taxonomy.yaml。没有已发布关联文章时只显示空目录。

## 上线前

执行 npm run check 和 npm run preview。检查语言切换、键盘搜索、阅读器、RSS 和 /llms-full.txt。检查站点地图无重复章节 URL，确认没有 example.com。若需 GitHub Actions，可将 check.yml.example 复制到 .github/workflows/check.yml。

静态托管使用 npm run build 和 dist。若采用 GitHub Pages，请使用根域名或独立域名，项目子路径不受支持。托管商日志、评论及隐私说明由站主自行管理。
