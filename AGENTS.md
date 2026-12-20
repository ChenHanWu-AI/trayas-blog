# Trayas Blog

After search changes, run `python scripts/test_search.py` on the latest dist with Playwright. See docs/guide.md for browser setup. Check both full-text exports when changing sources or publication dates.

Use the author's language. Read site.config.mjs, docs/guide.md and the example posts first. Never request production credentials or publish without approval.

For a local demo, skip setup, bind the dev server to 127.0.0.1, and verify both / and /en/ on the actual port. Keep the server running for the user. Never expose it publicly for a local preview.

For a fresh Fork, offer `npm run setup` or `npm run setup -- --en` after npm ci. Keep existing settings on configured sites. Run `npm run check` before publishing.

1. Check available columns with `npm run new -- --help` and tags with `npm run tags`. Preview paths with `npm run new -- harness slug --dry-run`. For a new post, run npm run new -- harness slug. Keep the Chinese and English paths paired. Verify the date and author. Do not overwrite existing files.
2. Preserve the supplied facts. Translate naturally. Suggest an independent summary in each language. Map tags through src/data/tag-pairs.json. Never invent sources.
3. Keep draft true until approved. Published posts are exported in full to RSS and llms-full.txt. Do not commit confidential drafts to public repositories.
4. For chapters, match series, order and commentKey in both versions. Never change an existing public slug or chapter number casually.
5. Run npm run check. Inspect the generated homepage, search, canonical, hreflang and both feeds. State which tests actually ran. Deployment is a separate action.

示例请求：根据我给的笔记建立双语草稿，沿用标签对照表，检查 SEO、RSS 和 AI 全文导出，未经确认不要发布。
