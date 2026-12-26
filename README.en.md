<div align="center">

# Trayas Blog

**Publish in two languages. Turn posts into books. Read with Echo.**

[中文](README.md) · [Deploy with AI](#deploy) · [Architecture](docs/architecture.md) · [Benchmarks](docs/benchmarks/README.md) · [Changelog](CHANGELOG.md)

![Trayas Blog](docs/cover-en.png)

[![Fork](docs/fork.svg)](https://github.com/ChenHanWu-AI/trayas-blog/fork) [![Demo](docs/demo.svg)](https://www.trayas.cn/)

Astro 5 · Markdown · BM25S · MCP · WebMCP · MIT

</div>

The static blog needs no database or API key. The live site showcases the reader. Run Echo and the dashboard locally.

## Try it on a passage

| Ask Echo | What happens |
|---|---|
| Find the Harness introduction and open it in English | Search, open the article and switch languages |
| What does this sentence mean? Give me an example | Explain the selection in context |
| Echo, make the selected words bold | Preview an undoable change without editing the source |

![One article, two reading layouts](docs/layouts.png)

## Measured results

| Result | Scope |
|---|---|
| **139 / 150** | [Echo text tasks, 27/30 held out](docs/benchmarks/README.md) |
| **1.52 s** | Median across those 150 scenarios using the pre-restart backend |
| **440.9 → 103.1 s** | [Local build with 3,000 synthetic bilingual pairs](docs/capacity-test.md) |

<a id="deploy"></a>

## Deploy with AI

Paste into Codex, Claude Code or Cursor. Starts with a local preview.

~~~text
Set up Trayas Blog. Read AGENTS.md and docs/deploy.md.
Keep existing work or clone https://github.com/ChenHanWu-AI/trayas-blog.git into a new directory.
Check Node 22.x (22.22.1+) and npm. On a fresh clone run npm ci, then npm run check.
Run npm run dev -- --host 127.0.0.1, verify / and /en/, and share the preview URL.
Only if I authorized my fork, domain and hosting project, configure site.config.mjs,
verify sample content is replaced, rerun checks and deploy only dist at the domain root.
Verify both languages and the sitemap. Otherwise stop at preview.
Never overwrite a live site, push upstream or expose dashboard ports or secrets.
~~~

## Run locally

~~~sh
git clone https://github.com/ChenHanWu-AI/trayas-blog.git
cd trayas-blog
npm ci
npm run dev
~~~

For Echo, stop the static preview first and run `python -B scripts/echo/preview.py` (Python 3.10+).

On a trusted computer, immediately open the [local dashboard](http://127.0.0.1:48773/admin/), set an admin password and enter a DeepSeek key. Selected text and page context may reach the model. Voice requires separate weights.

## Explore

| Area | Guides |
|---|---|
| Publishing | [Authoring](docs/guide.md) · [Agent Skills](docs/guide.md#agent-skills) · [Hosting](docs/deploy.md) |
| SEO / GEO | [BM25S](docs/bm25s.md) · [MCP](docs/mcp.md) · [WebMCP](docs/webmcp.md) |
| Echo | [Harness](docs/architecture.md) · [Voice](docs/echo/README.md) · [Editing](docs/echo/patch-lab.md) |
| Maintenance | [Admin](docs/local-admin.md) · [Contribute](CONTRIBUTING.md) · [MIT](LICENSE) |

<details>
<summary>Home, series and dark mode</summary>

![Home](docs/home-1440en.png)
![Series](docs/series-1440.png)
![Dark mode](docs/night.png)

</details>
