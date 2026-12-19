![Trayas Blog — One post. Two ways to read.](docs/cover-en.png)

<p align="center">
  <a href="https://github.com/ChenHanWu-AI/trayas-blog/fork"><img src="docs/fork.svg" width="136" alt="Fork on GitHub"></a>
  <a href="https://www.trayas.cn/en/"><img src="docs/demo.svg" width="116" alt="Live demo"></a>
</p>

<div align="center">

**[中文](README.md)** · [Try the reader](https://www.trayas.cn/en/series/claude-code/00/) · [Deploy](docs/deploy.md) · [Release notes](CHANGELOG.md)

</div>

# Trayas Blog

A lightweight Astro blog for writers who publish in Chinese and English. Maintain one Markdown file per language. Readers can land on a standalone post, then switch to a chapter view with the series outline on the left and section links on the right.

**No database, model API key or analytics service required.** The starter uses the [live site's layouts](https://www.trayas.cn/en/) with sample posts. Production content, private services and analytics are excluded.

![English series reader in dark mode](docs/night.png)

## Publish your first pair of posts

1. [Fork the repository](https://github.com/ChenHanWu-AI/trayas-blog/fork) and clone your copy. Use Node 22.19+ on the 22.x line and npm.
2. Start the local site.

~~~sh
npm ci
npm run dev
~~~

3. Set your domain, author, name and introductions in [site.config.mjs](site.config.mjs). An empty logo string displays the site name. Create two matching drafts.

~~~sh
npm run new -- harness my-first-post
~~~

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

## Try an AI-assisted edit

Open your Fork in a coding assistant and try this prompt.

> Read AGENTS.md and site.config.mjs. Rename the site to Field Notes and use a text wordmark. Turn my notes into Chinese and English drafts. Check the tag glossary and run npm run check. Show me the changes without publishing.

You can also edit everything by hand. Drafts are excluded from the build but remain visible in a public repository. The starter includes seven example categories, one series outline and optional same-origin Artalk comments.

[Report an issue](https://github.com/ChenHanWu-AI/trayas-blog/issues/new/choose) · [Contribute](CONTRIBUTING.md) · [Roadmap](CHANGELOG.md) · [MIT license](LICENSE) · [Asset notices](NOTICE.md)
