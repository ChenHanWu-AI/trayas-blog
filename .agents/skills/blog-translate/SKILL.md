---
name: blog-translate
description: Translate or synchronize an existing Trayas article, glossary tags and localized summaries. 翻译已有文章、同步中英文版本或核对标签。
---

# Trayas Blog · translate

Use docs/guide.md and src/data/tag-pairs.json. Locate src/content/blog/COLUMN/SLUG.md and src/content/en/blog/COLUMN/SLUG.md. Read both before changing either.

- Translate only the requested side from the approved source. If missing, create just that counterpart as a draft. For revised text compare the source diff, keeping independent target-language edits.
- Write idiomatic headings and a standalone localized summary. Preserve numbers, code, citations and their URLs. Point internal links to existing localized pages. Flag unsupported claims rather than inventing references.
- Look up each term with npm run tags -- TERM. Use the exact glossary spelling. Add a missing pair once, checking both languages for collisions. Match column, chapter, comment key, solutions and publication state. Do not silently publish or withdraw a counterpart to fix a mismatch.
- Run npm run check:article -- COLUMN/SLUG even for paired drafts, then npm run check for changed public content or glossary. Report machine checks separately from editorial review.

Check both update dates against their publication dates and keep related chapter IDs aligned.
