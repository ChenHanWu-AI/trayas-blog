<div align="center">

# Trayas Blog

**The author writes the post. You shape the page.**

An open-source personal blog built with Astro. Publish in two languages, search full text and read with Echo.

[中文](README.md) · [AI setup](#deploy) · [Architecture](docs/architecture.md) · [Benchmarks](docs/benchmarks/README.md) · [Changelog](CHANGELOG.md)

[![One phrase grows with each voice command · concept art](docs/echo/freedom/en-scale.webp)](docs/echo/tour.en.md)

**[Fork Trayas Blog](https://github.com/ChenHanWu-AI/trayas-blog/fork)** · [Try Echo](docs/echo/tour.en.md) · [Live reader](https://www.trayas.cn/series/claude-code/00/)

</div>

Publish technical notes in English and Chinese, then turn related posts into a book with a chapter outline. Each Markdown file powers both the standalone post and its chapter view. The static blog runs without a database or an API key.

In local preview, select a passage and ask **Echo** to rewrite it, add a note or change its style. Use text or voice, then undo any change. The original post and other readers’ views stay intact.

**[What's new](CHANGELOG.md#echo-reliability)** · If a second edit fails, Echo keeps your first edit. If the connection drops before the final reply, you can still see which changes took effect. [Engineering checks](docs/quality.md)

## Echo, your AI reading assistant

> The illustrations show interaction concepts. Custom requests use DeepSeek. Voice input also requires local models.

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

Free-form requests require your own DeepSeek key. **[Make your first edit →](docs/echo/tour.en.md)**

### Enable voice with R4

Use 64-bit Python 3.11. After `npm ci`, stop the text preview and run the commands below. Setup downloads R4 from [this repository's releases](https://github.com/ChenHanWu-AI/trayas-blog/releases/tag/echo-r4-v1), fetches SenseVoice from Hugging Face and installs Python dependencies in a dedicated environment.

~~~sh
npm run echo:setup
npm run echo:start
~~~

Only the second command is needed on subsequent runs. For custom vocabulary, install Fun-ASR Nano with `npm run echo:setup -- --hotwords` (about 1 GB extra). [Setup and cache](docs/echo/README.md#voice-setup)

## A future idea · What if the whole page could change shape?

“Connect the chapters I’ve read. When I tap a concept, unfold its examples.” This interactive map is a design exploration for a future version.

![Future concept for an interactive chapter map](docs/echo/freedom/en-map.webp)

## Measured results

| Result | Scope |
|---|---|
| **424 / 450** | [Echo text benchmark](docs/echo/stage3-regression.md#live) · 150 scenarios run three times, automatically scored. Baseline 426 / 450. |
| **1.56 s** | Median scenario time after refactoring. Both versions shared a local DeepSeek connection. [Earlier results](docs/benchmarks/README.md) |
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

## Start your own Astro blog

[Fork the repository](https://github.com/ChenHanWu-AI/trayas-blog/fork) and replace `YOUR-USERNAME` with your GitHub username. The static site only needs Node.js 22.x (22.22.1+) and npm.

~~~sh
git clone https://github.com/YOUR-USERNAME/trayas-blog.git
cd trayas-blog
npm ci
npm run dev
~~~

Set your site name, author and domain in [site.config.mjs](site.config.mjs). Replace the example posts using the [writing guide](docs/guide.md), run `npm run check` and [deploy only the dist directory](docs/deploy.md). To try Echo, stop the regular preview and follow the [local walkthrough](docs/echo/tour.en.md). Selected text and page context may reach the model.

## Explore

| Area | Guides |
|---|---|
| Publishing | [Authoring](docs/guide.md) · [Agent Skills](docs/guide.md#agent-skills) · [Hosting](docs/deploy.md) |
| SEO / GEO | [BM25S](docs/bm25s.md) · [MCP](docs/mcp.md) · [WebMCP](docs/webmcp.md) |
| Echo | [Harness](docs/architecture.md) · [Voice](docs/echo/README.md) · [Editing](docs/echo/editing.md) |
| Maintenance | [Admin](docs/local-admin.md) · [Contribute](CONTRIBUTING.md) · [MIT](LICENSE) |
