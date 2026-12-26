import { config } from '../site.config.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TAG_PAIRS } from '../src/lib/pairs.mjs';
import { pageMetadata, sitemapEntry } from '../astro.config.mjs';

const xml = fs.readFileSync('dist/sitemap-0.xml', 'utf8');
const entries = [...xml.matchAll(/<url><loc>(.*?)<\/loc>(.*?)<\/url>/gs)];
assert.ok(entries.length);
const urls = new Set(entries.map(([, url]) => url));
for (const [, url, body] of entries) {
  const path = decodeURIComponent(new URL(url).pathname);
  const page = pageMetadata(fs.readFileSync('dist' + path + 'index.html', 'utf8'));
  assert.ok(!page.noindex, url);
  assert.equal(body.match(/<lastmod>(.*?)<\/lastmod>/)?.[1], page.lastmod, url);
  for (const link of page.links) {
    if (urls.has(link.url) && link.url !== url) assert.ok(body.includes('href="' + link.url + '"'), url);
  }
}
// 检查所有实际生成的双语标签页，包括未达到索引门槛的页面。
const origin = config.url;
for (const [cn, translation] of Object.entries(TAG_PAIRS)) {
  const paths = ['/tags/' + cn + '/', '/en/tags/' + translation + '/'];
  const files = paths.map((path) => 'dist' + path + 'index.html');
  if (!files.some((file) => fs.existsSync(file))) continue;
  const expected = paths.map((path) => new URL(path, origin).href);
  const pages = new Map(files.map((file, i) => [expected[i], pageMetadata(fs.readFileSync(file, 'utf8'))]));
  assert.equal(pages.get(expected[0]).noindex, pages.get(expected[1]).noindex, cn);
  for (const [url, page] of pages) {
    assert.equal(urls.has(url), !page.noindex, url);
    assert.deepEqual(
      page.links.map((link) => link.url),
      expected,
      url,
    );
    if (!page.noindex)
      assert.deepEqual(
        sitemapEntry({ url }, pages).links.map((link) => link.url),
        expected,
      );
  }
}
console.log('Sitemap OK:', entries.length);
