# Trayas Blog

Keep article, translation and catalog checks in `src/lib/content-rules.mjs`. 中英文的 `relatedChapters` 和 `solutions` 必须包含相同的成员，顺序可不同，不能重复。章节编号必须存在于系列大纲中。修改站点地址、栏目或系列大纲后，重新构建并重启 MCP。仅修改文章时重新构建即可。

For browser tools read [docs/webmcp.md](docs/webmcp.md). Keep navigation scoped to published routes in webmcp.json. Keep body markers around Markdown only. Verify all 14 tools. Run python scripts/test_webmcp.py against a fresh example build in a compatible browser after search, TOC or navigation changes.

For MCP changes read [docs/mcp.md](docs/mcp.md). Keep the service optional and read-only. Preserve src/lib/article-id.mjs and update packages/mcp-server/schema.mjs and the client tests when changing the catalog format. Never fall back to cached data on read or validation failure. Rebuild with npm run check, run npm run test:skills and use npm --prefix packages/mcp-server ci followed by npm --prefix packages/mcp-server test. Verify /mcp-index.json contains published pairs only. Never expose a local listener publicly.

Use the repository skills in [.agents/skills](.agents/skills) when applicable. If the client does not discover them, read the relevant SKILL.md directly. Match setup → blog-setup, new content → blog-author, translation → blog-translate, indexing → blog-seo, regression review → blog-audit, release preparation → blog-publish. Run commands from the repository root. Replace COLUMN/SLUG with the article ID, without a locale prefix or .md.

Run `npm run check:article -- COLUMN/SLUG` on filled pairs, including drafts. For public output first run `npm run check`, then append the positional mode `visible`, `release` or `withdrawn` to the article check. See [the guide](docs/guide.md#agent-skills). After skill or workflow changes run `npm run test:skills` to verify an isolated publication and withdrawal. These checks do not grant permission to publish.

Check draft dates, chapter numbers and solution IDs before switching either draft flag. The local build record in .astro covers src, public, site.config.mjs, astro.config.mjs and dist. Rebuild after changes. Never edit the record or dist to clear failures. Keep .astro out of Git and hosting uploads.

Read [BM25S](docs/bm25s.md) when changing retrieval. Keep both language indexes, the browser and MCP aligned. Test with npm run check and npm --prefix packages/mcp-server test.

After search changes, run `python scripts/test_search.py` on the latest dist with Playwright. See docs/guide.md for browser setup. Check both full-text exports when changing sources or publication dates.

Use the author's language. Read site.config.mjs, docs/guide.md and the example posts first. Never request production credentials or publish without approval.

For a local demo, skip setup, bind the dev server to 127.0.0.1, and verify both / and /en/ on the actual port. Keep the server running for the user. Never expose it publicly for a local preview.

For a fresh Fork, offer `npm run setup` or `node scripts/setup.mjs --en` after npm ci. Keep existing settings on configured sites. Run `npm run check` before publishing.

1. Check available columns with `node scripts/new.mjs --help` and tags with `npm run tags`. Preview paths with `node scripts/new.mjs harness slug --dry-run`. For a new post, run npm run new -- harness slug. Keep the Chinese and English paths paired. Verify the date and author. Do not overwrite existing files.
2. Preserve the supplied facts. Translate naturally. Suggest an independent summary in each language. Map tags through src/data/tag-pairs.json. Never invent sources.
3. Keep draft true until approved. Published posts are exported in full to RSS and llms-full.txt. Do not commit confidential drafts to public repositories.
4. For chapters, match series, order and commentKey in both versions. Never change an existing public slug or chapter number casually.
5. Run npm run check. Inspect the generated homepage, search, canonical, hreflang and both feeds. State which tests actually ran. Deployment is a separate action.

示例请求：根据我给的笔记建立双语草稿，沿用标签对照表，检查 SEO、RSS 和 AI 全文导出，未经确认不要发布。

For performance changes, see [capacity measurements](docs/capacity-test.md). Verify both language indexes via unpackRows, compare MCP passages with the raw Markdown, and test same-date navigation. Deploy generated indexes and browser bundles together and restart MCP after a catalog format change.

## Local administration

Read [docs/local-admin.md](docs/local-admin.md) before editing the dashboard. Keep Echo settings administrator-only and the assistant on visitor pages only. Test against disposable data. Do not deploy the development server.


## Core workflow / 核心维护

[Shared core, private profiles and release checks / 统一核心、私有内容和版本验收](docs/core-release.md)

Read this before any site migration. Do not change origin or publish from a dirty tree. Keep private data outside Git. Run npm run guard and npm run test:admin after npm run check. Obtain separate approval before publishing or deploying.
