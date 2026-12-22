<div align="center">

# Trayas Blog 🎆

**AI 时代的轻量个人博客 · A bilingual Astro blog for people and AI tools**

![Astro 5](https://img.shields.io/badge/Astro-5-6d3ef0) ![Markdown](https://img.shields.io/badge/Markdown-ZH%20%2B%20EN-1762ce) ![Static](https://img.shields.io/badge/Static-No%20database-167455) ![MIT](https://img.shields.io/badge/Code-MIT-303744)

**[English](README.en.md)** · [AI 本地启动](#让-ai-在本地启动博客) · [阅读器实站](https://www.trayas.cn/series/claude-code/00/) · [部署指南](docs/deploy.md) · [★ Star](https://github.com/ChenHanWu-AI/trayas-blog)

</div>

<p align="center">
  <a href="https://github.com/ChenHanWu-AI/trayas-blog/fork"><img src="docs/fork.svg" width="136" alt="Fork on GitHub"></a>
  <a href="https://www.trayas.cn/"><img src="docs/demo.svg" width="116" alt="Live demo"></a>
</p>

![Trayas Blog · 写一篇博客，连成一本书](docs/cover.png)

为写技术博客、连载教程和双语笔记的人做的 **Astro 静态博客**。每种语言只写一份 Markdown。读者可以从搜索结果打开单篇文章，也可以切到三栏阅读器，接着读完整个系列。

**默认无需数据库、AI 密钥或评论服务。** 仓库使用示例文章，沿用 [Trayas 官网](https://www.trayas.cn/) 的界面。官网的私有后台、统计和文章没有打包进来。

## 让 AI 在本地启动博客

**复制下面整段话，发给能操作本机终端的 Codex、Claude Code 或 Cursor Agent。** 在电脑上打开一个空文件夹，允许助手在里面运行命令。只想看效果可以直接复制。想保留自己的版本，先 [Fork 一份](https://github.com/ChenHanWu-AI/trayas-blog/fork)，把下方仓库地址换成你的 Fork 地址。

~~~text
请直接帮我在这台电脑上运行 Trayas Blog，并打开浏览器预览。
仓库 https://github.com/ChenHanWu-AI/trayas-blog.git

1. 如果当前目录已是这个项目，先检查并保留现有改动。
   否则用 Git 把仓库克隆到一个新子目录，进入项目根目录。
2. 先读 AGENTS.md 和 README。检查 Git、Node.js 和 npm。
   推荐 Node 22.x（至少 22.22.1）和 npm 10.8.2+。
   缺工具时先说明，安装系统软件前征得我同意。
3. 新克隆的项目运行 npm ci。已有项目先检查依赖，避免重置环境。
   使用示例内容，跳过 setup，不改配置，不提交，不发布到公网。
4. 运行 npm run dev -- --host 127.0.0.1，保持服务运行。
   按终端实际输出的端口访问 / 和 /en/，确认两个首页能打开。
   如有错误，请排查并重试。无法解决时说明卡在哪一步。
5. 打开中文首页，发我可点击的本地链接、项目目录和停止、重启方法。
~~~

打开后试试 **中英文切换**，再从「系列」进入三栏阅读器。预览只在这台电脑上运行，关闭服务后链接就会失效。[准备公开上线？查看部署指南](docs/deploy.md)

### 阅读效果

![同一份 Markdown 的普通文章与系列阅读模式](docs/layouts.png)

## 把它变成你的博客

1. [Fork 到你的 GitHub](https://github.com/ChenHanWu-AI/trayas-blog/fork)。建议保留仓库名 `trayas-blog`，改名后记得同步修改下面两行命令。
2. 将 `YOUR-USERNAME` 换成你的 GitHub 用户名。推荐使用 Node.js 22.22.1+ 的 22.x 版本与 npm。

~~~sh
git clone https://github.com/YOUR-USERNAME/trayas-blog.git
cd trayas-blog
npm ci
npm run setup
npm run dev
~~~

3. 配置向导会预览域名、站名、署名和双语简介，输入 `y` 后保存。只想体验可跳过 setup。后续直接编辑 [site.config.mjs](site.config.mjs)。用下面的命令创建第一对草稿。

~~~sh
npm run new -- harness my-first-post
~~~

创建前可用 `node scripts/new.mjs harness my-first-post --dry-run` 预览路径。运行 `npm run tags -- 循环` 查询中英文标签。

中文在 `src/content/blog/harness/`，英文在 `src/content/en/blog/harness/`。编辑两份文件，核对标签和摘要，同时改为 `draft: false`。运行 `npm run check` 后用 `npm run preview` 检查正式构建。

**准备上线？** [从自己的 Fork 部署](docs/deploy.md) 可以保留上下游关系。[直接在 Vercel 复制模板](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FChenHanWu-AI%2Ftrayas-blog) 会走新项目流程。上线前请换掉 `example.com`、样稿、图标和分享图。

## 值得先试的三个地方

| 试一试 | 你会看到 |
| --- | --- |
| [打开导论](https://www.trayas.cn/harness/harness-engineering/)，点击「进入系列阅读」 | 同一篇文章多了章节大纲和小节目录。手机上用抽屉导航，切换模式保留当前小节。 |
| 按 Ctrl / ⌘ + K，再切到英文 | 两种语言分别搜索。构建时检查缺失的译文、章节编号和[标签对应关系](src/data/tag-pairs.json)。 |
| 打开 [llms.txt](https://www.trayas.cn/llms.txt) 和 [llms-full.txt](https://www.trayas.cn/llms-full.txt) | 前者给出目录与摘要，后者汇集公开文章的 Markdown 和来源链接。英文入口在 `/en/` 下。 |

### SEO 与 GEO，直接看输出

- **搜索与分享** · 自动生成 canonical、hreflang、JSON-LD、Open Graph、[站点地图](https://www.trayas.cn/sitemap-index.xml) 和 [RSS](https://www.trayas.cn/rss.xml)。系列阅读页指向原文，避免在站点地图中重复列出。
- **AI 阅读** · 可以把公开全文直接交给 AI 工具整理。导出文件不保证搜索排名或 AI 引用。草稿不会进入发布页面，公开仓库里的草稿源文件仍然可见。
- **项目知识库** · 用 [YAML](src/data/solutions/README.md) 按行业、场景和平台组织已有文章。默认展示空目录。

<details>
<summary><b>看更多界面 · 中文首页、系列目录、英文夜间模式和手机端</b></summary>

![中文首页](docs/home-1440.png)
![系列目录](docs/series-1440.png)
![英文夜间阅读](docs/night.png)
<img src="docs/home-390.png" width="320" alt="手机首页">

</details>

## 浏览器智能体 · WebMCP（实验性）

试着让支持 WebMCP 的浏览器助手「搜索 Harness，打开文章，跳到第三节，再切换到英文」。最多 14 个[浏览器工具](docs/webmcp.md)支持搜索、打开解决方案、阅读正文与查询来源，无需启动 MCP Server。

## 用 MCP 查询博客

中英文的 `relatedChapters` 和 `solutions` 必须包含相同的成员，顺序可不同，不能重复。章节编号必须存在于系列大纲中。

让 AI 搜索文章、读取系列章节、切换译文、追溯来源和查找解决方案。可选的[只读 MCP 服务](docs/mcp.md)提供 10 个工具和中英文目录，支持 stdio 和本机 Streamable HTTP。用自己的客户端试试「查找 Harness 导论并给我英文原文链接」。

构建会生成公开的 `/mcp-index.json`，含双语已发布正文。静态部署不需要运行 MCP 服务。服务端会校验索引、隐藏草稿配对，并在文件变化时刷新缓存。

## 给 AI 助手的第一条任务

仓库自带[六个 Agent Skills](docs/guide.md#agent-skills)，覆盖初始化、写稿、翻译、SEO、审计和发布准备。在支持仓库技能的客户端中试试 `$blog-author 根据我的笔记创建双语草稿，不发布`。也可以直接让助手读[对应的 SKILL.md](.agents/skills/blog-author/SKILL.md)。

双语稿写完后，运行 `npm run check:article -- 栏目ID/文章slug` 核对日期、章节、标签和解决方案。发布或撤稿前先跑 `npm run check`，再按[单篇验收指南](docs/guide.md#agent-skills)检查两版页面及 AI 导出。

在自己的 Fork 里打开 Codex 或 Claude Code，粘贴下面这段话。

> 先读 AGENTS.md 和 site.config.mjs。把站名改成「我的技术笔记」，用文字代替 Logo。根据我提供的笔记生成一对中英文草稿，按标签表核对翻译，运行 npm run check，告诉我修改了哪些文件。先不要发布。

也可以全程手动写作。[使用手册](docs/guide.md) 说明了系列骨架、可选 Artalk 评论和撤稿流程。首版提供中英配对发布、七个示例栏目和一个系列骨架。

## 参与项目

[报告问题](https://github.com/ChenHanWu-AI/trayas-blog/issues/new/choose) · [贡献指南](CONTRIBUTING.md) · [近期计划](CHANGELOG.md) · [MIT 代码许可](LICENSE) · [字体与品牌素材](NOTICE.md)

如果你用它搭了站，欢迎在 Issues 分享你的改造和第一次发文时遇到的问题。
