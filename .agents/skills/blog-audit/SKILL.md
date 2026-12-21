---
name: blog-audit
description: Run a local whole-site regression audit, including browser search, reading and navigation. 全站审计、搜索交互、移动端和阅读器回归检查。
---

# Trayas Blog · audit

Read docs/guide.md. Record the local revision and working tree status. Respect existing edits. For an audit, report issues before changing source unless fixes are requested.

1. Run npm run check. Stop relying on dist if the build fails. Inspect both homepages, a paired article, the series reader, canonical links, search indexes, RSS and full-text exports. Use blog-seo for indexing details.
2. Run python scripts/test_search.py on the fresh build with Playwright and Chromium (BROWSER_CHANNEL=msedge for Edge). This uses simulated queries. Also serve dist locally on loopback, search for a real title in each language and verify keyboard navigation, language switching and reader links on desktop and mobile.
3. Report defects with reproduction steps, impact and expected behavior. Separate automated results, manual observations and skipped checks. Re-run affected checks after any authorized fix. Do not write to production services.

Include npm run test:skills when auditing release workflows. Verify the local build record. Report stale inputs or modified outputs without editing dist.
