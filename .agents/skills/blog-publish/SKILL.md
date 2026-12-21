---
name: blog-publish
description: Prepare a paired publication or withdrawal and verify the static release locally. 上线前验收、双语发布准备或同步撤稿。
---

# Trayas Blog · publish

Read docs/guide.md and docs/deploy.md. Determine the exact article ID, operation and authorization. Preflight alone leaves source untouched. Do not infer permission to commit, push or deploy from a request for a readiness check.

1. Run npm run check:article -- COLUMN/SLUG. Review the actual diff, dates, rights, private data, placeholders, references and both translations. Resolve blockers before publishing. Draft Markdown is public if pushed to a public repository.
2. Only for an authorized publication set draft: false on both versions together. For withdrawal set both true, keeping the files and stable IDs. Preserve existing slugs, series orders and comment keys.
3. Run npm run check on the resulting tree. Only after success run npm run check:article -- COLUMN/SLUG release for publication or npm run check:article -- COLUMN/SLUG withdrawn for withdrawal. A draft-only review cannot certify a public build. Inspect both reader links for chapters and the relevant solution listing. Treat sample branding and example.com as unfinished setup.
4. Report target origin, changed files, command results, and whether public deployment actually occurred. Separate local preparation from hosted deployment. Never deploy a failed check. Follow only the owner's authorized hosting procedure.

After withdrawal verify removal from llms.txt and llms-full.txt in both languages. Rebuild from source if the build record or exports disagree. A local check cannot confirm CDN cache removal.
