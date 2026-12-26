<div align="center">

# Trayas Blog

**The author writes the post. You shape the page.**

[中文](README.md) · [AI setup](#deploy) · [Architecture](docs/architecture.md) · [Benchmarks](docs/benchmarks/README.md) · [Changelog](CHANGELOG.md)

[![One phrase grows with each voice command · concept art](docs/echo/freedom/en-scale.webp)](docs/echo/tour.en.md)

**[Fork Trayas Blog](https://github.com/ChenHanWu-AI/trayas-blog/fork)** · [Try Echo](docs/echo/tour.en.md) · [Live reader](https://www.trayas.cn/series/claude-code/00/)

</div>

Trayas is a bilingual Markdown blog with an optional reading assistant. Select a passage and ask **Echo** to rewrite it, add a note or change its style. Keep adjusting by text or voice, then undo. Your edits stay in your browser. The source and everyone else’s view stay intact.

> The illustrations show interaction concepts. The static blog needs no model. Echo runs in local preview.

## Start with a sentence

**“Echo, put a Chinese translation below this paragraph.”** Keep the original in sight, then ask for an example of an unfamiliar term.

![A translation sits directly beneath the original](docs/echo/freedom/en-translate.webp)

**“Echo, make the background darker and the text a little bigger.”** Change the page as you read.

![Three treatments of the same passage](docs/echo/freedom/en-night.webp)

## Try two actions without an API key

Use a trusted computer with Node 22.x (22.22.1+) and Python 3.10+. Already cloned the repo? Run the last two commands from its root.

~~~sh
git clone https://github.com/ChenHanWu-AI/trayas-blog.git
cd trayas-blog
npm ci
python -B scripts/echo/preview.py
~~~

Immediately [set a local admin password](http://127.0.0.1:48773/admin/). Open the [English home page](http://127.0.0.1:48773/en/) and click **Echo**. Try “Find & open Harness” or “Tags → 中文”. These two preset actions make no model calls.

Free-form requests require your own DeepSeek key. Voice also needs local models. **[Make your first edit →](docs/echo/tour.en.md)**

## A future idea · What if the whole page could change shape?

“Connect the chapters I’ve read. When I tap a concept, unfold its examples.” This interactive map is a design exploration for a future version.

![Future concept for an interactive chapter map](docs/echo/freedom/en-map.webp)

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
