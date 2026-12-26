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

**把技术博客写成一本能连着读的书。** 每篇文章只维护一对中英文 Markdown。读者从搜索进入单篇文章，切到系列阅读器后，可以沿着左侧大纲读下一章，也可以从右侧目录跳到某一节。

[打开普通文章](https://www.trayas.cn/harness/harness-engineering/) · [进入三栏阅读器](https://www.trayas.cn/series/claude-code/00/) · [看英文版](https://www.trayas.cn/en/series/claude-code/00/)

![同一篇文章的普通视图与系列阅读器](docs/layouts.png)

<details>
<summary>更多截图 · 首页、系列目录、夜间模式与手机端</summary>

![中文首页](docs/home-1440.png)
![系列目录](docs/series-1440.png)
![英文夜间阅读](docs/night.png)
<img src="docs/home-390.png" width="320" alt="手机首页">

</details>

## AI 能帮你做什么

**博客本身无需数据库或模型密钥。** 以下功能按需使用，模型与授权由你选择的客户端提供。

| 你想做什么 | 可以这样问 | 接入方式 |
| --- | --- | --- |
| 写作和维护 | 根据我的笔记创建中英文草稿，检查标签，先不发布。 | [6 个 Agent Skills](docs/guide.md#agent-skills) |
| 在外部 AI 客户端查资料 | 找到 Harness 导论，列出参考来源和英文链接。 | [13 个只读 MCP 工具](docs/mcp.md) |
| 在浏览器里阅读 | 读一下当前小节，切到英文版，保留阅读位置。 | [最多 14 个 WebMCP 工具](docs/webmcp.md) / [Codex + Chrome](docs/webmcp.md#codex--chrome-devtools-mcp) · 实验性 |

**亲手试试** · 在支持 WebMCP 的浏览器打开[实站首页](https://www.trayas.cn/)，调用 `navigate_page`，传入 `{"page":"solutions"}`，就能打开解决方案目录。首页提供 7 个工具，普通文章 13 个，系列章节 14 个。

## Fork 后在本地运行

[Fork 这个仓库](https://github.com/ChenHanWu-AI/trayas-blog/fork)，将 `YOUR-USERNAME` 换成你的 GitHub 用户名。推荐 Node.js 22.x（至少 22.22.1）和 npm 10.8.2+。

~~~sh
git clone https://github.com/YOUR-USERNAME/trayas-blog.git
cd trayas-blog
npm ci
npm run dev
~~~

打开终端显示的本地地址，访问 `/en/` 查看英文版。仓库提供示例文章和实站布局，提供可选的[本机管理后台](docs/local-admin.md)，支持访问统计、爬虫报告、评论审核和 Echo 设置。官网文章、账号和运行数据不分发。

### 让 AI 在本地启动博客

<details>
<summary>展开复制给 Codex、Claude Code 或 Cursor 的启动提示词</summary>

在空文件夹中打开支持终端的助手。要在自己的 Fork 上工作，请先替换仓库地址。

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

</details>

### 发布第一篇双语文章

停止预览后，在项目根目录运行配置向导并创建草稿。

~~~sh
npm run setup
npm run new -- harness my-first-post
~~~

编辑 [中文目录](src/content/blog/harness/) 和 [英文目录](src/content/en/blog/harness/) 下的 `my-first-post.md`。按[标签表](src/data/tag-pairs.json)核对译名，两版同时设为 `draft: false`，再运行 `npm run check`。

**上线前**请替换示例域名、文章、图标和分享图。公开仓库中的草稿源文件也能被看到。[从 Fork 部署到域名根目录 →](docs/deploy.md)

## 搜索、引用与内容组织

**[BM25S 站内搜索](docs/bm25s.md)** · 试试在示例站搜 `补丁 Harness`。构建时预先计算中英文关键词分数，网页搜索、WebMCP 和 MCP 共用检索逻辑，无需搜索服务器。

- **SEO** · 文章和阅读器共用规范地址。构建生成双语互链、JSON-LD 和分享卡片。查看[站点地图](https://www.trayas.cn/sitemap-index.xml)与 [RSS](https://www.trayas.cn/rss.xml)。
- **GEO** · [llms.txt](https://www.trayas.cn/llms.txt) 提供目录和摘要，[llms-full.txt](https://www.trayas.cn/llms-full.txt) 提供公开全文与来源。导出文件不保证搜索排名或 AI 引用。
- **多系列阅读** · [添加双语大纲](docs/guide.md#multi-series)，让每个系列独立编号。发布后目录、阅读器、站内搜索和 AI 工具同步更新。
- **解决方案** · [按行业、场景与平台组织文章](src/data/solutions/README.md)，同一篇文章可以同时属于系列和解决方案。

[使用手册](docs/guide.md) · [站点配置](site.config.mjs) · [部署指南](docs/deploy.md)

## 双层搜索架构

**3000 对中英文文章（6000 个 Markdown 文件）在本地用 103.1 秒完成构建**，比优化前的 440.9 秒缩短约 77%。MCP 首次搜索从 14.31 秒降至 2.31 秒。

以上为同一台 16 GB 内存的 Windows 电脑使用合成文章的单次测量，未测试线上并发。[查看 100、500、1000、3000 对文章的构建、内存与搜索数据](docs/capacity-test.md)

[双语检索评测与已知局限](docs/search-audit.md)

可直接输入不带问号的常见中英文问题。每篇文章最多提供三个命中小节，词项覆盖较低时会显示“部分匹配”。

搜文章标题，直接打开原文。搜正文里的技术词，结果会带上命中小节的标题和链接。中英文独立建索引，浏览器本地检索，无需 API 密钥。

```mermaid
flowchart TB
    MD["Markdown · Published pairs"] --> A["Articles · BM25S"]
    MD --> S["Headings + atomic blocks"]
    S --> B["Passages · BM25S"]
    A --> R["RRF · one vote per article per list"]
    B --> R
    R --> U["Site search · section links"]
    U -.-> W["WebMCP · experimental"]
    R --> M["MCP · article search"]
    B --> P["MCP · passages + context"]
    classDef source fill:#11283e,color:#fafafa,stroke:#11283e
    classDef index fill:#d8f5ed,color:#123a36,stroke:#258578
    classDef fusion fill:#ffedcf,color:#613d12,stroke:#d29032
    class MD source
    class A,B index
    class R fusion
```

## 参与项目

[报告问题](https://github.com/ChenHanWu-AI/trayas-blog/issues/new/choose) · [贡献指南](CONTRIBUTING.md) · [近期计划](CHANGELOG.md) · [MIT 代码许可](LICENSE) · [字体与品牌素材](NOTICE.md)

如果你用它搭了站，欢迎在 Issues 分享你的改造和第一次发文时遇到的问题。


## Core workflow / 核心维护

[Shared core, private profiles and release checks / 统一核心、私有内容和版本验收](docs/core-release.md)
