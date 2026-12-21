# 部署自己的博客 / Deploy your blog

发布或撤稿先按[单篇验收](guide.md#agent-skills)操作。构建记录保留在本机 .astro，仅托管 dist。

Before a release or withdrawal follow the [article checks](guide.md#agent-skills) in the same checkout. Keep the local .astro build record private.

[中文 README](../README.md) · [English README](../README.en.md)

首次配置可在 npm ci 后运行 `npm run setup`，确认预览后提交 site.config.mjs。已配置过的站点请手动修改。

For a fresh Fork, run `node scripts/setup.mjs --en` after npm ci. Review and commit site.config.mjs. Edit it directly for later changes.

## 从 Fork 发布 / Deploy an existing Fork

1. [Fork Trayas Blog](https://github.com/ChenHanWu-AI/trayas-blog/fork)。在自己的仓库修改 [site.config.mjs](../site.config.mjs)，url 填完整域名，例如 `https://notes.example.org`，不加尾斜杠。部署在域名根目录，暂不支持 /repo/ 子路径。
2. 在本地用 Node 22.22.1+（22.x）运行 `npm ci` 和 `npm run check`。提交修改后，在托管平台导入自己的 Fork。
3. Vercel 使用 [Import Git Repository](https://vercel.com/new)，Cloudflare Pages 参照 [Astro 指南](https://developers.cloudflare.com/pages/framework-guides/deploy-an-astro-site/)。构建命令为 `npm run build`，输出目录为 `dist`。无需配置数据库或 API Key。
4. 如果平台首次部署才分配域名，把地址写回配置再构建。打开 /sitemap-0.xml、/rss.xml、/en/llms-full.txt，核对域名、署名和文章。不要发布使用 example.com 的正式站点。

Fork the repository, edit site.config.mjs and import your copy into Vercel or Cloudflare Pages. Use a domain root with no trailing slash. Build with npm run build and serve dist. If the host assigns a domain on the first deploy, update the URL and rebuild. Inspect the sitemap, feeds and AI exports before sharing.

## 直接复制 / Copy the template

[Deploy with Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FChenHanWu-AI%2Ftrayas-blog)

直接复制不保证保留 GitHub Fork 关系。希望同步上游更新的用户，请先 Fork 再导入。
The copy flow may create a separate repository. Fork first if you want to track upstream changes.
