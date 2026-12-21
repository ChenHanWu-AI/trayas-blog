---
name: blog-seo
description: Inspect indexing, canonical URLs, hreflang, sitemap, structured data and AI exports. 专项检查 SEO、GEO、收录和全文导出。
---

# Trayas Blog · seo

Start from a fresh npm run build. If it fails report the failure. Run node scripts/check_sitemap.mjs and node scripts/check.mjs against that build.

- For a published target run npm run check:article -- COLUMN/SLUG visible. Check the rendered head for localized title, description, canonical, reciprocal hreflang and valid Article or BlogPosting data. Compare both RSS and llms-full.txt entries with the source attribution, dates and links.
- Check robots.txt, llms.txt and the sitemap index at the configured origin. Verify readers canonicalize to their articles, and noindex pages and duplicate reader URLs stay outside the sitemap.
- A draft can be checked without visible. Do not expose it to test indexing. Report affected URLs, evidence and repairs in priority order. Distinguish local output from actual indexing or AI citations. Make changes only if requested.

Check article listings in both llms.txt files and their corresponding full-text entries. Rebuild if the local record is missing or stale.
