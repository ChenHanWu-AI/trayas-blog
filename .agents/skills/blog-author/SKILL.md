---
name: blog-author
description: Create or organize article drafts, series chapters and solution entries from author material. 新建双语草稿、系列章节或解决方案归档。
---

# Trayas Blog · author

Use the supplied material and docs/guide.md. Ask for missing source text if only a topic was provided without a writing request. Preserve established slugs, author voice, facts and attribution.

1. Inspect node scripts/new.mjs --help and npm run tags. For a project, inspect src/data/solutions/README.md, existing YAML titles and taxonomy first. Reuse the matching ID or define bilingual metadata with the first article. Resolve ambiguous classification with the author.
2. For a new ID preview node scripts/new.mjs COLUMN SLUG --dry-run then remove --dry-run to create both files. If either exists inspect it and edit only the requested version. Never replace existing work with a scaffold.
3. Check the dates, add localized titles, descriptions, summaries, content and verified sources. Keep both new files draft: true. Use blog-translate for the counterpart. Never commit confidential drafts to a public repository.
4. For chapters consult src/data/claude-code-series.ts or src/data/series/<id>.yaml and docs/guide.md#multi-series. Choose a free existing order and a unique commentKey shared by the pair. Keep series, order, relatedChapters and solutions consistent. Never renumber published chapters.
5. When both texts are ready run npm run check:article -- COLUMN/SLUG. Report the two paths, classification and any missing material. Do not publish.

Check update dates, related chapter numbers and project IDs before changing visibility. Reserve only orders listed in the current series.
