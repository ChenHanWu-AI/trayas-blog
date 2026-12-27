<div align="center">

# Trayas Blog

**文章由作者写，页面由你改。**

基于 Astro 的开源个人博客，支持中英双语、全文搜索和 AI 辅助阅读。

[English](README.en.md) · [AI 部署](#deploy) · [架构](docs/architecture.md) · [实测](docs/benchmarks/README.md) · [更新](CHANGELOG.md)

[![连续说「再大点」，同一行字逐级放大 · 交互概念图](docs/echo/freedom/zh-scale.webp)](docs/echo/tour.md)

**[Fork Trayas Blog](https://github.com/ChenHanWu-AI/trayas-blog/fork)** · [试用 Echo](docs/echo/tour.md) · [在线阅读器](https://www.trayas.cn/series/claude-code/00/)

</div>

Trayas 是一个用 Markdown 写作的开源博客系统。写一篇技术笔记，既能单独发布，也能收进带目录的系列教程。两种阅读方式共用一份原稿，静态站点无需数据库或模型密钥。

想让读者自己调整页面？在本机开启 **Echo**，选中一段话，用文字或语音改写、加注、调整样式。修改随时可撤销，原稿和其他读者的页面不受影响。

**[最近更新](CHANGELOG.md#echo-reliability)** · 连续修改时，第二次失败会保留第一次的成果。即使最后一句回复断线，Echo 也会显示已经生效的操作。[查看工程检查](docs/quality.md)

## AI博客助手 Echo · 自由编辑

> 以下为交互概念图。自定义指令需配置 DeepSeek，语音输入另需本地模型。

**「Echo，把这段翻译成中文，插在原文下面。」** 读到陌生的术语，再让它补一个例子。

![原文保留，中文译文插入段落下方](docs/echo/freedom/zh-translate.webp)

**「Echo，把背景调暗一点，正文再大一点。」** 改的是正在读的网页。

![同一篇文章的三种阅读配色](docs/echo/freedom/zh-night.webp)

## 先试两个动作，无需密钥

在可信的个人电脑上，使用 Node 22.22.1+（22.x）和 Python 3.10+。已克隆的用户从仓库根目录执行最后两行即可。

~~~sh
git clone https://github.com/ChenHanWu-AI/trayas-blog.git
cd trayas-blog
npm ci
python -B scripts/echo/preview.py
~~~

立即[设置本机管理员密码](http://127.0.0.1:48773/admin/)，再打开[本地首页](http://127.0.0.1:48773/)，点击左下角 **Echo**。试试「搜索并打开 Harness」或「标签页 → English」。这两条预设路径不调用模型。

自由问答和编辑需要自己的 DeepSeek 密钥。**[开始编辑 →](docs/echo/tour.md)**

### 开启语音 · R4

使用 64 位 Python 3.11。完成 `npm ci` 后，先关闭普通预览，再运行下面两条命令。首次安装会从[本仓库 Release](https://github.com/ChenHanWu-AI/trayas-blog/releases/tag/echo-r4-v1)下载 R4，从 Hugging Face 下载 SenseVoice，并安装独立的 Python 环境。

~~~sh
npm run echo:setup
npm run echo:start
~~~

以后只需运行第二条。需要自定义热词时用 `npm run echo:setup -- --hotwords` 加装 Fun-ASR Nano，约 1 GB。[配置与本地缓存](docs/echo/README.md#voice-setup)

## 未来设想 · 如果整页都能重排

「把我读过的章节连成地图。点一个概念，就展开它的例子。」这是我们想探索的阅读方式，当前版本尚未提供交互地图。

![未来设想：以 Agent loop 为中心的章节地图](docs/echo/freedom/zh-map.webp)

## 三组实测

| 成绩 | 测试范围 |
|---|---|
| **424 / 450** | [Echo 重构版文字场景自动评分](docs/echo/stage3-regression.md#live)，150 题各跑三次，原版 426 / 450 |
| **1.56 s** | 重构版场景耗时中位数，两版共用本地 DeepSeek 通道。[历史实验](docs/benchmarks/README.md) |
| **440.9 → 103.1 s** | [3,000 对合成双语文章，本地单机构建](docs/capacity-test.md) |

<a id="deploy"></a>

## AI 一键部署

复制给 Codex、Claude Code 或 Cursor。默认先在本地预览。

~~~text
帮我部署 Trayas Blog。先读 AGENTS.md 和 docs/deploy.md。
已有项目保留改动，否则把 https://github.com/ChenHanWu-AI/trayas-blog.git 克隆到新目录。
检查 Node 22.22.1+（22.x）和 npm。新副本执行 npm ci，然后 npm run check。
用 npm run dev -- --host 127.0.0.1 启动，检查 / 和 /en/，给我预览链接。
若我明确指定并授权了自己的 Fork、域名和托管项目，配置 site.config.mjs，
确认已替换示例内容，重新检查，仅部署 dist 到该项目根域，验收双语页面和 sitemap。
未授权公网发布就停在预览。不要覆盖已有站点、推送上游或公开后台与密钥。
~~~

## 搭建自己的个人博客

先 [Fork 仓库](https://github.com/ChenHanWu-AI/trayas-blog/fork)，将下面的 `YOUR-USERNAME` 换成你的 GitHub 用户名。静态博客只需 Node.js 22.x（22.22.1 及以上）和 npm。

~~~sh
git clone https://github.com/YOUR-USERNAME/trayas-blog.git
cd trayas-blog
npm ci
npm run dev
~~~

在 [site.config.mjs](site.config.mjs) 填写站名、作者和域名，按[写作指南](docs/guide.md)替换中英文示例文章。运行 `npm run check` 后，只需[部署 dist 目录](docs/deploy.md)。想试 Echo，请先停止普通预览，再按[本机教程](docs/echo/tour.md)启动。选区和相关页面内容可能发送给模型。

## 继续探索

| 方向 | 文档 |
|---|---|
| 写作与发布 | [双语写作](docs/guide.md) · [Agent Skills](docs/guide.md#agent-skills) · [部署](docs/deploy.md) |
| SEO / GEO | [BM25S](docs/bm25s.md) · [MCP](docs/mcp.md) · [WebMCP](docs/webmcp.md) |
| Echo | [Harness](docs/architecture.md) · [语音](docs/echo/README.md) · [可逆编辑](docs/echo/editing.md) |
| 维护 | [后台](docs/local-admin.md) · [参与贡献](CONTRIBUTING.md) · [MIT](LICENSE) |
