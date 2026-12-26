<div align="center">

# Trayas Blog

**文章由作者写，页面由你改。**

[English](README.en.md) · [AI 部署](#deploy) · [架构](docs/architecture.md) · [实测](docs/benchmarks/README.md) · [更新](CHANGELOG.md)

[![连续说「再大点」，同一行字逐级放大 · 交互概念图](docs/echo/freedom/zh-scale.webp)](docs/echo/tour.md)

**[Fork Trayas Blog](https://github.com/ChenHanWu-AI/trayas-blog/fork)** · [试用 Echo](docs/echo/tour.md) · [在线阅读器](https://www.trayas.cn/series/claude-code/00/)

</div>

Trayas 是一个双语 Markdown 博客。打开本地阅读助手 **Echo**，选中一段话，用文字或语音改写、加注、调整样式。改到喜欢为止，随时撤销。作者的原稿和其他读者的页面都不受影响。

> 下图为交互概念设计。静态博客无需模型，Echo 在本机运行。

## 自由编辑，从一句话开始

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

自由问答和编辑需要自己的 DeepSeek 密钥，语音还需本地模型。 **[开始编辑 →](docs/echo/tour.md)**

## 未来设想 · 如果整页都能重排

「把我读过的章节连成地图。点一个概念，就展开它的例子。」这是我们想探索的阅读方式，当前版本尚未提供交互地图。

![未来设想：以 Agent loop 为中心的章节地图](docs/echo/freedom/zh-map.webp)

## 三组实测

| 成绩 | 测试范围 |
|---|---|
| **139 / 150** | [Echo 文字任务首跑，留出题 27/30](docs/benchmarks/README.md) |
| **1.52 s** | 上述 150 个场景的耗时中位数，使用重启前的本地后端 |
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

## 自己运行

~~~sh
git clone https://github.com/ChenHanWu-AI/trayas-blog.git
cd trayas-blog
npm ci
npm run dev
~~~

体验 Echo 时，先停止普通预览，再运行 `python -B scripts/echo/preview.py` （Python 3.10+）。

在可信个人电脑上立即打开 [本机后台](http://127.0.0.1:48773/admin/)，设置管理员密码，再填 DeepSeek 密钥。选区和页面上下文可能发送给模型。语音需另配权重。

## 继续探索

| 方向 | 文档 |
|---|---|
| 写作与发布 | [双语写作](docs/guide.md) · [Agent Skills](docs/guide.md#agent-skills) · [部署](docs/deploy.md) |
| SEO / GEO | [BM25S](docs/bm25s.md) · [MCP](docs/mcp.md) · [WebMCP](docs/webmcp.md) |
| Echo | [Harness](docs/architecture.md) · [语音](docs/echo/README.md) · [可逆编辑](docs/echo/patch-lab.md) |
| 维护 | [后台](docs/local-admin.md) · [参与贡献](CONTRIBUTING.md) · [MIT](LICENSE) |
