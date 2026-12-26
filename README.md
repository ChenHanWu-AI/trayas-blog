<div align="center">

# Trayas Blog

**写双语博客，连载成书，让 Echo 陪你读。**

[English](README.en.md) · [AI 一键部署](#deploy) · [架构](docs/architecture.md) · [实测](docs/benchmarks/README.md) · [更新记录](CHANGELOG.md)

![Trayas Blog](docs/cover.png)

[![Fork](docs/fork.svg)](https://github.com/ChenHanWu-AI/trayas-blog/fork) [![Demo](docs/demo.svg)](https://www.trayas.cn/)

Astro 5 · Markdown · BM25S · MCP · WebMCP · MIT

</div>

静态博客无需数据库和模型密钥。官网可体验阅读器，Echo 和管理后台在本机按需开启。

## 从一段文字开始

| 告诉 Echo | 页面上的变化 |
|---|---|
| 找到 Harness 导论，打开英文版 | 搜索、打开文章、切换语言 |
| 这句话什么意思？举个例子 | 结合选区与文章上下文解释 |
| Echo，把选中的词加粗 | 临时修改当前页面，可撤销，原稿不变 |

![一篇文章，两种阅读布局](docs/layouts.png)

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

<details>
<summary>查看首页、目录和夜间模式</summary>

![Home](docs/home-1440.png)
![Series](docs/series-1440.png)
![Dark mode](docs/night.png)

</details>
