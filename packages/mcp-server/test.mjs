import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { readFile } from 'node:fs/promises';
import { listen } from './http.mjs';
import { loadCatalog } from './catalog.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
async function connect(t, transport) {
  const client = new Client({ name: 'trayas-tests', version: '1' });
  t.after(() => client.close());
  await client.connect(transport);
  return client;
}

async function query(client, name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  assert(!result.isError, result.content[0].text);
  assert.deepEqual(result.structuredContent, JSON.parse(result.content[0].text));
  return result.structuredContent;
}

test('Streamable HTTP serves the real build and restricts access', async (t) => {
  const server = listen(0);
  t.after(() => server.close());
  await once(server, 'listening');
  const url = new URL('http://127.0.0.1:' + server.address().port + '/mcp');
  const client = await connect(t, new StreamableHTTPClientTransport(url));
  assert.equal((await client.listTools()).tools.length, 13);
  const catalog = await loadCatalog();
  assert.equal(await loadCatalog(), catalog, 'unchanged file should reuse validated object');
  for (const lang of ['zh', 'en']) {
    assert.equal(catalog[lang].retrieval.precomputed, true);
    const post = catalog[lang].articles[0];
    const result = await query(client, 'list_columns', { lang });
    assert.equal(result.total, catalog[lang].columns.length);
    assert.ok(
      result.items.length && result.items.every((c) => c.no && c.description && Number.isInteger(c.count)),
    );
    if (post) {
      const base = new URL('../../dist/' + (lang === 'en' ? 'en/' : ''), import.meta.url);
      const read = async (name) => JSON.parse(await readFile(new URL(name + '.json', base), 'utf8'));
      const { retrieval, searchBoth, unpackRows } = await import('../../src/lib/chunks.mjs');
      const rows = unpackRows((await read('search-index')).filter((row) => row.commentKey));
      const index = await retrieval(rows, await read('search-bm25'));
      assert(index.chunks.precomputed && catalog[lang].retrieval.chunks.precomputed);
      for (const [i, row] of rows.entries()) {
        const expected = row.chunks.map((c) => [c.anchor, c.path, c.text]);
        assert.deepEqual(
          catalog[lang].retrieval.rows[i].chunks.map((c) => [c.anchor, c.path, c.text]),
          expected,
        );
      }
      const list = await query(client, 'search_chunks', {
        lang,
        query: rows[0].chunks[0].text.trim().split(/\s+/)[0].slice(0, 80),
      });
      assert(list.total > 0);
      const { id, part } = list.items[0];
      const single = await query(client, 'get_chunk', { lang, id, part });
      const context = await query(client, 'get_chunk_context', { lang, id, part });
      assert(context.items.some((c) => c.part === part && c.text === single.text));
      assert(single.text.length > 0);
      assert(index.precomputed);
      const term = post.title.trim().split(/\s+/)[0].slice(0, 160);
      const matches = await query(client, 'search_articles', { lang, query: term });
      assert(matches.total > 0 && matches.items[0].score > 0);
      assert.deepEqual(
        matches.items.map((hit) => [new URL(hit.url).pathname, hit.score]),
        searchBoth(index, term)
          .slice(0, 10)
          .map((hit) => [rows[hit.id].url, hit.fusion]),
      );
      for (const hit of matches.items) {
        assert.equal(typeof hit.weak, 'boolean');
        assert(hit.sections.length <= 3);
        assert.equal(new Set(hit.sections.map((s) => s.url)).size, hit.sections.length);
        for (const s of hit.sections) assert(s.url.startsWith(hit.url + '#'));
      }
      const item = await query(client, 'get_article', { lang, id: post.id });
      assert.equal(item.url, post.url);
      assert(post.text.startsWith(item.text));
    }
  }
  assert.equal((await fetch(url)).status, 405);
  assert.equal(
    (await fetch(url, { method: 'POST', headers: { origin: 'https://outside.invalid' } })).status,
    403,
  );
});

test('stdio exercises every tool, paging, invalid input and live withdrawals', async (t) => {
  const tmp = mkdtempSync(join(root, '.test-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }));
  const dir = join(tmp, 'packages/mcp-server');
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(tmp, 'dist'));
  mkdirSync(join(tmp, 'src/lib'), { recursive: true });
  for (const file of [
    'chunks.mjs',
    'sections.mjs',
    'bm25s.mjs',
    'article-id.mjs',
    'content-rules.mjs',
    'series-defs.mjs',
    'site-plan.mjs',
  ]) {
    copyFileSync(join(root, '../../src/lib', file), join(tmp, 'src/lib', file));
  }
  mkdirSync(join(tmp, 'src/data'));
  writeFileSync(join(tmp, 'site.config.mjs'), "export const config = {url:'https://example.org'}");
  writeFileSync(join(tmp, 'src/data/columns.ts'), "export const COLUMN_IDS = ['notes']");
  writeFileSync(
    join(tmp, 'src/data/claude-code-series.ts'),
    "export const SERIES_ID='demo'; export const chapters=[0,1,2].map(order=>({order}))",
  );
  for (const name of [
    'articles',
    'catalog',
    'schema',
    'navigation',
    'references',
    'related',
    'search',
    'server',
    'service',
    'tools',
  ]) {
    copyFileSync(join(root, name + '.mjs'), join(dir, name + '.mjs'));
  }
  const id = 'notes/intro';
  const data = { version: 1 };
  const file = join(tmp, 'dist/mcp-index.json');
  for (const lang of ['zh', 'en']) {
    const url = 'https://example.org/';
    const base = url + (lang === 'zh' ? '' : 'en/');
    const post = {
      id,
      lang,
      date: '2026-01-01T00:00:00.000Z',
      reader: base + 'series/demo/00/',
      column: 'notes',
      url: base + id + '/',
      title: lang === 'zh' ? '导论' : 'Intro',
      text: '🌱Hello',
      summary: 'demo',
      tags: ['AI'],
      series: 'demo',
      order: 0,
      related: [1],
      solutions: ['shop'],
      sources: [{ title: 'ref', url: 'https://example.org/' }],
    };
    data[lang] = {
      columns: [{ id: 'notes', name: 'Notes', url: base + 'notes/' }],
      series: { id: 'demo', title: 'Demo', url: base + 'series/demo/' },
      solutions: [
        {
          id: 'shop',
          title: 'Shop',
          summary: 'Example',
          url: base + 'solutions/shop/',
          industry: 'retail',
          scenario: 'ads',
          platforms: ['mall'],
        },
      ],
      articles: [
        post,
        {
          ...post,
          id: 'notes/next',
          url: base + 'notes/next/',
          title: 'Next',
          reader: base + 'series/demo/01/',
          order: 1,
          related: [],
          solutions: [],
        },
      ],
    };
  }
  writeFileSync(file, JSON.stringify(data));
  const c = await connect(
    t,
    new StdioClientTransport({ command: process.execPath, args: [join(dir, 'server.mjs')], cwd: root }),
  );
  const call = (name, args) => query(c, name, args);
  const tools = (await c.listTools()).tools;
  assert.equal(tools.length, 13);
  assert(tools.every((tool) => tool.annotations.readOnlyHint));
  assert.equal((await c.listResources()).resources.length, 2);
  const resource = await c.readResource({ uri: 'trayas://catalog/en' });
  assert.equal(JSON.parse(resource.contents[0].text)[0].title, 'Intro');
  assert.equal((await call('search_articles', { query: '导论' })).items[0].id, id);
  assert.equal((await call('search_articles', { query: 'hello', limit: 1 })).nextOffset, 1);
  assert.equal(
    (await call('search_articles', { query: 'ＨＥＬＬＯ 导论', column: 'notes' })).items[0].id,
    id,
  );
  assert.equal((await call('search_articles', { query: 'hello', column: 'other' })).total, 0);
  assert.equal((await call('search_articles', { query: 'hello missing' })).total, 0);
  assert.equal((await call('get_article', { id, length: 1 })).text, '🌱');
  assert.equal((await call('get_article', { id, offset: 1 })).text, 'Hello');
  assert.equal((await call('get_translation', { id })).title, 'Intro');
  assert.equal((await call('list_columns')).items[0].count, 2);
  assert.equal((await call('list_series')).series[0].chapters.total, 2);
  assert.equal((await call('get_chapter', { series: 'demo', order: 0 })).id, id);
  assert.equal((await call('get_related_articles', { id })).items[0].id, 'notes/next');
  assert.equal((await call('get_sources', { id })).items[0].title, 'ref');
  assert.equal((await call('list_solutions', { platform: 'mall' })).total, 1);
  assert.equal((await call('get_solution', { id: 'shop' })).articles.total, 1);
  for (const args of [
    { id: '../etc' },
    { id: 'notes/draft' },
    { id, length: 16001 },
    { id, lang: 'de' },
    { id, offset: -1 },
  ]) {
    assert((await c.callTool({ name: 'get_article', arguments: args })).isError);
  }
  const save = (value) => writeFileSync(file, JSON.stringify(value));
  const bad = async (name, args) => assert((await c.callTool({ name, arguments: args })).isError);
  const hidden = structuredClone(data);
  hidden.zh.articles[0].draft = true;
  save(hidden);
  for (const lang of ['zh', 'en']) {
    await bad('get_article', { id, lang });
    await bad('get_translation', { id, lang });
    await bad('get_sources', { id, lang });
    await bad('get_chapter', { series: 'demo', order: 0, lang });
    assert.equal((await call('list_solutions', { lang })).total, 0);
    assert.equal((await call('search_articles', { lang, query: 'Hello' })).total, 1);
    const listing = await c.readResource({ uri: 'trayas://catalog/' + lang });
    assert(!listing.contents[0].text.includes(id));
  }
  // A different order with a matching reader must still fail across languages.
  for (const invalid of [
    { related: [] },
    { related: [999] },
    { related: [1, 1] },
    { order: 2, reader: 'https://example.org/en/series/demo/02/' },
    { order: 999, reader: 'https://example.org/en/series/demo/999/' },
    { reader: 'https://elsewhere.invalid/en/series/demo/00/' },
    { reader: 'https://example.org/series/demo/00/' },
    { reader: 'https://example.org/en/series/demo/01/' },
    { updated: '2025-12-31T23:59:59.999Z' },
    { solutions: [] },
    { solutions: ['shop', 'shop'] },
    { draft: 'false' },
    { text: 42 },
    { tags: [null] },
    { sources: [{ title: 'bad', url: 'file:///private' }] },
    { lang: 'zh' },
    { url: 'https://example.org/wrong/' },
    { id: 'notes/missing' },
    { extra: 'unexpected' },
    { solutions: ['unknown'] },
  ]) {
    const broken = structuredClone(data);
    Object.assign(broken.en.articles[0], invalid);
    save(broken);
    await bad('get_article', { id, lang: 'zh' });
    save(data);
    assert.equal((await call('get_article', { id })).title, '导论');
  }
  for (const mutate of [
    (d) => {
      d.en.columns[0].url = d.zh.columns[0].url;
    },
    (d) => {
      d.zh.columns[0].url = 'https://wrong.invalid/notes/';
    },
    (d) => {
      d.zh.solutions[0].url = 'https://wrong.invalid/solutions/shop/';
    },
    (d) => {
      d.en.solutions[0].industry = 'other';
    },
    (d) => {
      d.en.solutions[0].scenario = 'other';
    },
    (d) => {
      d.en.solutions[0].platforms = [];
    },
    (d) => {
      for (const site of [d.zh, d.en]) {
        site.articles[0].order = 999;
        site.articles[0].reader = site.series.url + '999/';
      }
    },
  ]) {
    const broken = structuredClone(data);
    mutate(broken);
    save(broken);
    await bad('list_columns', {});
    save(data);
    assert.equal((await call('get_article', { id })).title, '导论');
  }
  writeFileSync(file, '{"version":1,');
  await bad('list_columns', {});
  save(data);
  assert.equal((await call('get_article', { id })).title, '导论');
  rmSync(file);
  await bad('get_article', { id });
  const reordered = structuredClone(data);
  for (const lang of ['zh', 'en']) {
    const site = reordered[lang];
    site.solutions.push({
      ...site.solutions[0],
      id: 'other',
      url: site.solutions[0].url.replace('/shop/', '/other/'),
    });
    site.articles[0].solutions = lang === 'zh' ? ['shop', 'other'] : ['other', 'shop'];
    site.articles[0].related = lang === 'zh' ? [1, 2] : [2, 1];
    site.solutions[0].platforms = lang === 'zh' ? ['a', 'b'] : ['b', 'a'];
    site.articles[0].updated = site.articles[0].date;
  }
  reordered.en.articles.reverse();
  save(reordered);
  assert.equal((await call('get_translation', { id })).title, 'Intro');
  assert.equal((await call('list_solutions')).total, 2);
  const long = structuredClone(data);
  const longId = 'notes/' + 'x'.repeat(252);
  for (const lang of ['zh', 'en']) {
    long[lang].articles[0].id = longId;
    long[lang].articles[0].url = long[lang].articles[0].url.replace(id, longId);
  }
  save(long);
  assert.equal((await call('get_article', { id: longId })).id, longId);
  await bad('get_article', { id: longId + 'x' });
  save(data);
  assert.equal((await call('get_article', { id })).title, '导论');
  // A corrupt range must invalidate the catalog, not return cached results.
  for (const ranges of [
    [{ start: 0, end: 500, path: 'A', anchor: 'a' }],
    [
      { start: 0, end: 4, path: 'A', anchor: 'a' },
      { start: 3, end: 5, path: 'B', anchor: 'b' },
    ],
  ]) {
    const invalid = structuredClone(data);
    invalid.zh.articles[0].spans = ranges;
    save(invalid);
    await bad('search_articles', { query: 'hello' });
  }
  const revised = structuredClone(data);
  revised.en.articles[0].title = 'Start';
  save(revised);
  assert.equal((await call('get_translation', { id })).title, 'Start');
  for (const lang of ['zh', 'en']) data[lang].articles = [];
  writeFileSync(file, JSON.stringify(data));
  assert.equal((await call('search_articles', { query: 'hello' })).total, 0);
  assert((await c.callTool({ name: 'get_article', arguments: { id } })).isError);
  writeFileSync(file, '{}');
  assert((await c.callTool({ name: 'list_columns', arguments: {} })).isError);
});
