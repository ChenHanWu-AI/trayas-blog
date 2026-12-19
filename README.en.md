# Trayas Blog

**A lightweight Astro blog for bilingual writers.** [中文](README.md) · [Live site](https://www.trayas.cn/en/) · [Fork](https://github.com/ChenHanWu-AI/trayas-blog/fork)

![English homepage](docs/home-1440en.png)

Write a post in Markdown and read it as a standalone article or a chapter in a three-column guide. Each language has its own search index, RSS feed and plain-text exports. No database, analytics service or model key is required. The production site uses different articles and a separate backend.

## Quick start

Fork and clone your copy. Use Node 22.19+ on the 22.x line and npm.

~~~sh
npm ci
npm run dev
~~~

Set your origin, name, author, logo and introductions in [site.config.mjs](site.config.mjs). Use an empty logo string for a text wordmark. Replace the bundled icons, social images and sample content before launch.

~~~sh
npm run new -- harness my-first-post
~~~

Edit the drafts under src/content/blog and src/content/en/blog. Publish both together by setting draft to false. An [AI assistant](AGENTS.md) can help translate. A draft in a public Git repository is still public.

~~~sh
npm run check
npm run preview
~~~

Deploy at the domain root. Build with npm run build and publish dist. Change example.com before deployment. Optional Artalk comments require a same-origin service at /artalk/.

## One Markdown source per language, two layouts

![Series reader](docs/reader-1440.png)

- Switch between article and chapter views at the current section. Both point to the article's canonical URL.
- Search with Ctrl/⌘ + K. Organize project notes under Solutions.
- Inspect canonical links, hreflang, JSON-LD, Open Graph, XML sitemaps and RSS.
- Open /en/llms.txt for summaries and /en/llms-full.txt for Markdown. These exports make content easy to ingest, without guaranteeing citations or search rankings.

[Code license](LICENSE) · [Assets](NOTICE.md) · [Issues](https://github.com/ChenHanWu-AI/trayas-blog/issues)
