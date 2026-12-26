<div align="center">

# Trayas Blog 🎆

**A lightweight bilingual Astro blog for people and AI tools**

![Astro 5](https://img.shields.io/badge/Astro-5-6d3ef0) ![Markdown](https://img.shields.io/badge/Markdown-ZH%20%2B%20EN-1762ce) ![Static](https://img.shields.io/badge/Static-No%20database-167455) ![MIT](https://img.shields.io/badge/Code-MIT-303744)

**[中文](README.md)** · [AI quick start](#preview-locally-with-ai) · [Try the reader](https://www.trayas.cn/en/series/claude-code/00/) · [Deploy](docs/deploy.md) · [★ Star](https://github.com/ChenHanWu-AI/trayas-blog)

</div>

<p align="center">
  <a href="https://github.com/ChenHanWu-AI/trayas-blog/fork"><img src="docs/fork.svg" width="136" alt="Fork on GitHub"></a>
  <a href="https://www.trayas.cn/en/"><img src="docs/demo.svg" width="116" alt="Live demo"></a>
</p>

![Trayas Blog — One post. Two ways to read.](docs/cover-en.png)

**Turn a collection of posts into a book readers can follow.** Keep one Markdown file per language. Readers can land on a standalone post, switch to the series reader and use the chapter list on the left or jump to a section on the right.

[Read a post](https://www.trayas.cn/en/harness/harness-engineering/) · [Open the reader](https://www.trayas.cn/en/series/claude-code/00/) · [Switch to Chinese](https://www.trayas.cn/series/claude-code/00/)

![The same article as a standalone post and a chapter](docs/layouts.png)

<details>
<summary>More screenshots · Homepage, series outline, dark mode and mobile</summary>

![English homepage](docs/home-1440en.png)
![Series outline](docs/series-1440.png)
![Reading in dark mode](docs/night.png)
<img src="docs/home-390.png" width="320" alt="Mobile homepage">

</details>

## What can an AI assistant do here?

**The blog runs without a database or model API key.** Choose the integrations you want. Your client handles model access and authorization.

| Goal | Try asking | Integration |
| --- | --- | --- |
| Write and maintain posts | Draft a post in Chinese and English from my notes. Check the tags and leave both drafts unpublished. | [6 Agent Skills](docs/guide.md#agent-skills) |
| Research from an AI client | Find the Harness introduction, its sources and the English permalink. | [13 read-only MCP tools](docs/mcp.md) |
| Read in the browser | Summarize this section, then switch to Chinese and keep my place. | [Up to 14 WebMCP tools](docs/webmcp.md) / [Codex + Chrome](docs/webmcp.md#codex--chrome-devtools-mcp) · Experimental |

**Try it yourself** · Open the [live homepage](https://www.trayas.cn/en/) in a compatible browser. Call `navigate_page` with `{"page":"solutions"}` to open the solutions directory. The homepage offers 7 tools, standalone posts 13 and series chapters 14.

## Run your fork locally

[Fork the repository](https://github.com/ChenHanWu-AI/trayas-blog/fork) and replace `YOUR-USERNAME` with your GitHub username. Use Node.js 22.x (22.22.1 or later) and npm 10.8.2+.

~~~sh
git clone https://github.com/YOUR-USERNAME/trayas-blog.git
cd trayas-blog
npm ci
npm run dev
~~~

Open the local URL printed by Astro and visit `/en/` for English. The starter ships with sample posts and the live site's layouts. The optional [local dashboard](docs/local-admin.md) includes traffic and crawler reports, moderation and administrator-only Echo settings. Live articles, credentials and production data are excluded.

### Preview locally with AI

<details>
<summary>Copy a setup prompt for Codex, Claude Code or Cursor</summary>

Start in an empty folder with an assistant that has terminal access. To use your own fork, replace the repository URL first.

~~~text
Run Trayas Blog on this computer and open a preview in my browser.
Repository https://github.com/ChenHanWu-AI/trayas-blog.git

1. If this workspace already contains the project, preserve my changes.
   Otherwise, clone the repo into a new folder and enter the project root.
2. Read AGENTS.md and the English README. Check Git, Node.js and npm.
   Use Node 22.x (22.22.1 or later) and npm 10.8.2+.
   Ask before installing any missing system tools.
3. Run npm ci in a fresh clone. In an existing checkout, inspect the
   dependencies first. Use the demo content and skip setup.
   Leave the config alone. Do not commit, push or deploy publicly.
4. Run npm run dev -- --host 127.0.0.1 and keep it running.
   Use the port printed by Astro. Verify that / and /en/ both load.
   Troubleshoot errors and retry. Explain any remaining blocker.
5. Open /en/ in my browser. Give me clickable local links, the project
   path and instructions for stopping and restarting the server.
~~~

</details>

### Publish your first bilingual post

Stop the preview, then run the setup wizard and create a pair of drafts.

~~~sh
node scripts/setup.mjs --en
npm run new -- harness my-first-post
~~~

Edit `my-first-post.md` in the [Chinese](src/content/blog/harness/) and [English](src/content/en/blog/harness/) folders. Check the [tag glossary](src/data/tag-pairs.json), set both drafts to `draft: false` and run `npm run check`.

**Before going live**, replace the sample domain, posts, icons and social cards. Draft source files remain visible in public repositories. [Deploy your fork at the domain root →](docs/deploy.md)

## Discovery and organization

**[BM25S search](docs/bm25s.md)** · Try `patch Harness` in the English starter. The build precomputes separate Chinese and English scores for the search dialog, WebMCP and MCP. No search service required.

- **SEO** · Reader pages point to the original post as canonical. The build generates language alternates, JSON-LD and social previews. Inspect the [sitemap](https://www.trayas.cn/sitemap-index.xml) and [RSS feed](https://www.trayas.cn/en/rss.xml).
- **GEO** · [llms.txt](https://www.trayas.cn/en/llms.txt) lists posts and summaries. [llms-full.txt](https://www.trayas.cn/en/llms-full.txt) exports published text and sources. Neither guarantees rankings or citations.
- **Multiple series** · [Add a bilingual outline](docs/guide.md#multi-series). Each series has its own chapter numbers. Publishing updates the menus, reader, search and agent tools.
- **Solutions** · [Group existing posts by industry, use case and platform](src/data/solutions/README.md). A post can belong to both a series and a solution.

[Author guide](docs/guide.md) · [Site settings](site.config.mjs) · [Deployment](docs/deploy.md)

## How search works

**A local build of 3,000 Chinese–English article pairs (6,000 Markdown files) took 103.1 seconds**, down 77% from 440.9 seconds. The first MCP search took 2.31 seconds, down from 14.31 seconds.

Each measurement comes from a single run with synthetic posts on the same Windows PC with 16 GB of RAM. We didn't test concurrent traffic. [See build times, memory use and search latency for 100, 500, 1,000 and 3,000 pairs](docs/capacity-test.md#capacity-results)

[Search evaluation and limitations](docs/search-audit.md#english-summary)

Ask a question with or without a question mark. Results show up to three matching sections per article and flag partial matches.

Search by title to open an article or by a term in the body to jump to a matching section. Each language has its own static indexes. Browser search works without a model or API key.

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

## Contribute

[Report an issue](https://github.com/ChenHanWu-AI/trayas-blog/issues/new/choose) · [Contribute](CONTRIBUTING.md) · [Roadmap](CHANGELOG.md) · [MIT license](LICENSE) · [Asset notices](NOTICE.md)


## Core workflow / 核心维护

[Shared core, private profiles and release checks / 统一核心、私有内容和版本验收](docs/core-release.md)
