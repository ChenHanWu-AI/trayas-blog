import { plan } from '../src/lib/site-plan.mjs';
import { validateCatalog } from '../src/lib/content-rules.mjs';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { verifyBuild } from './build_record.mjs';
import { parse } from 'parse5';
import { config } from '../site.config.mjs';

const read = (path) => readFileSync('dist/' + path, 'utf8');
const directives = read('robots.txt')
  .split(/\r?\n/)
  .map((line) => line.trim());
assert(directives.includes('Sitemap: ' + config.url + '/sitemap-index.xml'), 'robots.txt sitemap origin');
assert(existsSync('dist/sitemap-index.xml'), 'Missing sitemap index');
const sitemap = read('sitemap-0.xml');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]));
assert.equal(urls.filter((u) => u.pathname.startsWith('/en/')).length * 2, urls.length);
for (const u of urls) assert.equal(u.origin, config.url);
function* elements(node) {
  if (node.tagName) yield [node.tagName, Object.fromEntries(node.attrs.map((a) => [a.name, a.value])), node];
  for (const child of node.childNodes || []) yield* elements(child);
}
const html = readdirSync('dist', { recursive: true }).filter((f) => f.endsWith('.html'));
for (const file of html) {
  const page = read(file);
  const nodes = [...elements(parse(page))];
  const canonical = nodes.find(([, a]) => a.rel === 'canonical')?.[1].href;
  if (file !== '404.html') assert(canonical?.startsWith(config.url + '/'), file);
  for (const [tag, a, node] of nodes) {
    if (tag === 'script' && a.type === 'application/ld+json') JSON.parse(node.childNodes[0].value);
    for (const raw of [a.href, a.src]) {
      if (!raw?.startsWith('/') || raw.startsWith('//')) continue;
      const path = decodeURIComponent(new URL(raw, config.url).pathname);
      assert(existsSync('dist' + path + (path.endsWith('/') ? 'index.html' : '')), file + ' -> ' + path);
    }
  }
}
const catalog = JSON.parse(read('mcp-index.json'));
assert.equal(catalog.version, 1);
validateCatalog(catalog, plan);
for (const prefix of ['', 'en/']) {
  const posts = JSON.parse(read(prefix + 'search-index.json')).filter((p) => p.commentKey);
  const lang = prefix ? 'en' : 'zh';
  const { articles, solutions } = catalog[lang];
  assert.deepEqual(
    articles.map((a) => a.url).sort(),
    posts.map((p) => config.url + p.url).sort(),
    lang + ' MCP URLs',
  );
  for (const article of articles) {
    assert.equal(article.lang, lang);
    assert.equal(article.url, config.url + '/' + prefix + article.id + '/');
    assert(!('draft' in article || 'commentKey' in article));
  }
  for (const s of solutions)
    assert(
      articles.some((a) => a.solutions.includes(s.id)),
      s.id,
    );
  const seen = new Set();
  for (const post of posts) {
    assert.equal(post.lang, prefix ? 'en' : 'zh', post.url);
    assert.equal(post.url.startsWith('/en/'), Boolean(prefix), post.url);
    assert(!seen.has(post.url), 'Duplicate search result ' + post.url);
    seen.add(post.url);
  }
  const feed = read(prefix + 'rss.xml').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  const links = [...feed.matchAll(/<link>([^<]+)<\/link>/g)].map((match) => match[1]);
  assert.equal(links.shift(), config.url + '/' + prefix, 'RSS channel URL');
  assert.deepEqual(
    links.sort(),
    posts.map((post) => config.url + post.url).sort(),
    prefix + 'RSS article URLs',
  );
  const index = read(prefix + 'llms.txt');
  for (const endpoint of ['llms-full.txt', 'rss.xml']) {
    const target = config.url + '/' + prefix + endpoint;
    assert(index.includes(target), 'Missing from ' + prefix + 'llms.txt: ' + target);
  }
  const text = read(prefix + 'llms-full.txt');
  for (const post of posts) {
    const link = config.url + post.url;
    assert(text.includes(link), link);
    const article = read(post.url.slice(1) + 'index.html');
    const reader = [...elements(parse(article))].find(([, a]) => a.class === 'reader-open')?.[1].href;
    if (!reader) continue;
    const view = read(reader.slice(1) + 'index.html');
    assert(view.includes('rel="canonical" href="' + link + '"'), reader);
    assert(!sitemap.includes('<loc>' + config.url + reader + '</loc>'), reader);
  }
}
verifyBuild();
if (config.url === 'https://example.com')
  console.log('Demo only: set url in site.config.mjs before deployment.');
console.log('Verified', html.length, 'pages, local links, JSON-LD, article exports and reader URLs.');
