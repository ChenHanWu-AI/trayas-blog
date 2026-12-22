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

A lightweight Astro blog for writers who publish in Chinese and English. Maintain one Markdown file per language. Readers can land on a standalone post, then switch to a chapter view with the series outline on the left and section links on the right.

**No database, model API key or analytics service required.** The starter uses the [live site's layouts](https://www.trayas.cn/en/) with sample posts. Production content, private services and analytics are excluded.

## Preview locally with AI

**Open an empty folder in a coding assistant with local terminal access**, such as Codex, Claude Code or Cursor Agent. Copy the entire prompt below and allow the assistant to run commands. To keep your own copy, [fork the repo](https://github.com/ChenHanWu-AI/trayas-blog/fork) and replace the URL with your fork’s clone URL. For a quick look, use the prompt as written.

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

Try switching languages, then open a chapter under **Series**. The preview is available on this computer while the server runs. [Ready to publish? Read the deployment guide](docs/deploy.md).

### Reader preview

![English series reader in dark mode](docs/night.png)

## Publish your first pair of posts

1. [Fork the repository](https://github.com/ChenHanWu-AI/trayas-blog/fork). Keep the name `trayas-blog` or adjust both commands below.
2. Replace `YOUR-USERNAME` with your GitHub username. Use Node.js 22.22.1+ (22.x) and npm.

~~~sh
git clone https://github.com/YOUR-USERNAME/trayas-blog.git
cd trayas-blog
npm ci
node scripts/setup.mjs --en
npm run dev
~~~

3. The optional setup wizard previews your domain, title, author and bilingual descriptions before saving. Skip it to try the demo. To change settings later, edit [site.config.mjs](site.config.mjs). Create your first drafts.

~~~sh
npm run new -- harness my-first-post
~~~

Preview paths with `node scripts/new.mjs harness my-first-post --dry-run` before creating files. Run `npm run tags -- loops` to look up a bilingual tag.

Edit the files under `src/content/blog/harness/` and `src/content/en/blog/harness/`. Check the [tag glossary](src/data/tag-pairs.json), set both drafts to false and run `npm run check`. Use `npm run preview` to inspect the build.

[Deploy your Fork](docs/deploy.md) to retain the upstream connection, or [copy the template to Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FChenHanWu-AI%2Ftrayas-blog). Replace example.com, sample posts, icons and social cards first.

## Explore the output

- **Two reading modes.** Switch layouts at the current section. On phones, open the chapter list and page outline in drawers.
- **Bilingual search.** Use Ctrl / ⌘ + K. The build checks translation pairs, tags and chapter numbers.
- **SEO.** Canonical URLs, hreflang, JSON-LD, Open Graph, [sitemaps](https://www.trayas.cn/sitemap-index.xml) and [RSS](https://www.trayas.cn/en/rss.xml). Chapter views point to the original article.
- **GEO.** Inspect the [article index](https://www.trayas.cn/en/llms.txt) and [full Markdown export](https://www.trayas.cn/en/llms-full.txt). These give AI tools readable input without promising rankings or citations.
- **Solutions.** [Group posts into projects](src/data/solutions/README.md) by industry, use case and platform. The directory starts empty.

<details>
<summary><b>Preview the homepage, both layouts and mobile view</b></summary>

![English homepage](docs/home-1440en.png)
![The same post in two layouts](docs/layouts.png)
<img src="docs/home-390.png" width="320" alt="Mobile homepage">

</details>

## Browse with WebMCP (experimental)

Ask a compatible browser assistant to find the Harness article, jump to section three and switch to Chinese. Up to 14 [browser tools](docs/webmcp.md) support search, navigation, article reading and reference lookup without a running MCP server.

## Query your blog with MCP

Both translations must list the same distinct chapter and solution IDs, in any order. Chapter numbers must exist in the series outline.

Connect a client to the optional [read-only MCP server](docs/mcp.md#local-setup) via stdio or local Streamable HTTP. Ten tools cover search, chapters, translations, sources, related posts and solutions. Try asking for the English version of the Harness introduction.

Each build exports published Markdown in both languages to the public `/mcp-index.json` file. Static hosting requires no running MCP service. The server validates the index, excludes draft pairs and refreshes cached content when the file changes.

## Try an AI-assisted edit

[Six repository skills](docs/guide.md#agent-skills) cover setup, drafting, translation, SEO, site audits and release checks. Try `$blog-author Turn my notes into bilingual drafts without publishing.` If your client cannot discover skills, ask it to read [the authoring instructions](.agents/skills/blog-author/SKILL.md) directly.

Check a finished pair with `npm run check:article -- COLUMN/SLUG`. Before publishing or withdrawing a post, run `npm run check` and follow the [article checks](docs/guide.md#agent-skills) to verify both pages and their exports.

Open your Fork in a coding assistant and try this prompt.

> Read AGENTS.md and site.config.mjs. Rename the site to Field Notes and use a text wordmark. Turn my notes into Chinese and English drafts. Check the tag glossary and run npm run check. Show me the changes without publishing.

You can also edit everything by hand. Drafts are excluded from the build but remain visible in a public repository. The starter includes seven example categories, one series outline and optional same-origin Artalk comments.

[Report an issue](https://github.com/ChenHanWu-AI/trayas-blog/issues/new/choose) · [Contribute](CONTRIBUTING.md) · [Roadmap](CHANGELOG.md) · [MIT license](LICENSE) · [Asset notices](NOTICE.md)
