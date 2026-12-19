<div align="center">

# Trayas Blog

**AI 时代的轻量个人博客 · A bilingual Astro blog for people and AI tools**

中文 · [English](README.en.md)　|　[官网实站](https://www.trayas.cn/)　|　[三栏阅读](https://www.trayas.cn/series/claude-code/00/)　|　[**Fork 一份**](https://github.com/ChenHanWu-AI/trayas-blog/fork)

![Astro 5](https://img.shields.io/badge/Astro-5-6d3ef0) ![Markdown](https://img.shields.io/badge/Markdown-ZH%20%2B%20EN-1762ce) ![Static](https://img.shields.io/badge/Static-No%20database-167455) ![MIT](https://img.shields.io/badge/Code-MIT-303744)

</div>

![开源版中文首页](docs/home-1440.png)

写一篇教程，既可以放在博客里，也可以编入一本带章节导航的在线手册。两种阅读界面共用一份 Markdown。每种语言都有自己的网页、RSS、搜索和纯文本全文。

**默认不需要数据库、模型 API Key 或统计服务。** 项目从 Trayas 官网提取，沿用官网布局，替换为可编辑的示例文章。官网另有独立后台和统计服务。

## 先跑起来

1. [Fork](https://github.com/ChenHanWu-AI/trayas-blog/fork) 后克隆自己的仓库。建议使用 Node.js 22.19+ 的 22.x 版本和 npm。
2. 在仓库根目录运行以下命令，打开终端显示的地址。

~~~sh
npm ci
npm run dev
~~~

3. 打开 [site.config.mjs](site.config.mjs)，填写域名、名称、作者和中英文简介。把 `logo` 设为空字符串可以直接用站名。上线前替换示例标识、图标和分享图。

## 试着发一篇

~~~sh
npm run new -- harness my-first-post
~~~

这会生成一对中文和英文草稿。编辑两个文件，填写标题和摘要，同时改为 `draft: false`。可使用 [AI 助手指南](AGENTS.md) 辅助翻译。私密稿件不要提交到公开 Git 仓库。

~~~sh
npm run check
npm run preview
~~~

在 Vercel 或 Cloudflare Pages 导入你的 Fork，构建命令为 `npm run build`，输出目录为 `dist`。使用域名根路径，正式发布前替换 example.com。详见[操作手册](docs/guide.md)。

## 从文章切换到系列

![三栏阅读器](docs/reader-1440.png)

左侧是系列大纲，右侧是当前文章的目录。手机端通过抽屉访问。上下章跳过草稿，切换模式跟随当前小节，回到顶部时清除旧锚点。

<details>
<summary>查看系列目录、英文首页与手机端</summary>

![系列目录](docs/series-1440.png)
![English homepage](docs/home-1440en.png)
<img src="docs/home-390.png" width="320" alt="手机端首页">

</details>

## 你可以直接验证的功能

| 体验 | 在本地打开 |
| --- | --- |
| 双语博客 | / 和 /en/，使用 Ctrl / ⌘ + K 搜索本语言文章 |
| 系列教程 | /series/claude-code/00/，原文、系列阅读共用规范地址 |
| 项目知识库 | /solutions/，按行业、场景和平台整理文章 |
| SEO | /sitemap-index.xml、/rss.xml，页面含 canonical、hreflang、JSON-LD、Open Graph |
| GEO | /llms.txt 提供目录和摘要，/llms-full.txt 提供公开文章全文，英文版加 /en 前缀 |
| 自动验收 | npm run check 检查配对、链接、站点地图、结构化数据和阅读页 |

全文导出便于 AI 工具读取，不保证收录、排名或引用。可选自托管 Artalk 评论默认关闭。

[使用手册](docs/guide.md) · [AI 工作流](AGENTS.md) · [反馈问题](https://github.com/ChenHanWu-AI/trayas-blog/issues) · [代码许可](LICENSE) · [素材说明](NOTICE.md)
