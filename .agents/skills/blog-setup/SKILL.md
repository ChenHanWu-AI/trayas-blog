---
name: blog-setup
description: Initialize a fresh Trayas Blog fork, configure branding or start a local preview. 初始化博客、修改站点配置或本地预览。
---

# Trayas Blog · setup

Read site.config.mjs and the setup section in docs/guide.md. Work at the fork root. Preserve existing edits.

- For a local preview leave branding and samples alone. On a fresh checkout use npm ci. Run node node_modules/astro/astro.js dev --host 127.0.0.1, use the actual port printed, verify / and /en/, and give the local URL and stop instructions.
- For a new site collect the root origin, site name, author and both descriptions. Run npm run setup (or node scripts/setup.mjs --en) only on the starter config. Review the proposed changes before accepting. For an already customized site edit only requested fields. Preserve the comment setting and unrelated keys.
- Check the diff and run npm run check after configuration. Compare the generated canonical origin with the requested domain. Flag remaining sample posts, social image, icons and About/Privacy text for review. Setup does not replace them. Keep credentials out of site.config.mjs.
