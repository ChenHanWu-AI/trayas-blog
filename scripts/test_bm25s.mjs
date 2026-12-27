import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { tokenize, plainText, prepare, serialize, rank, contribution } from '../src/lib/bm25s.mjs';

const doc = (body, title = '') => ({ title, body, tags: [], description: '' });
const ids = (index, query, limit) => rank(index, query, limit).map((hit) => hit.id);

test('public slug is a weak alias independent of host, locale and column', async () => {
  const rows = [{ ...doc('timing'), url: '/en/compute/first-byte/' }, doc('', 'byte')];
  const saved = await serialize(rows);
  const index = await prepare(
    [{ ...rows[0], url: 'https://example.org/compute/first-byte/' }, rows[1]],
    saved,
  );
  assert(index.precomputed);
  assert.deepEqual(ids(index, 'byte'), [1, 0]);
  assert.deepEqual(ids(index, 'first-byte'), [0]);
  assert.deepEqual(ids(index, 'compute'), []);
});

test('Chinese segmentation, mixed scripts, compatibility and identifiers', () => {
  assert.deepEqual(tokenize('上下文压缩机制'), ['上下文', '压缩', '机制']);
  assert.deepEqual(tokenize('Ａｇｅｎｔ权限管理 C++ C# Node.js GPT-4 KV Cache tool_use café'), [
    'agent',
    '权限',
    '管理',
    'c++',
    'c#',
    'node.js',
    'gpt-4',
    'kv',
    'cache',
    'tool_use',
    'café',
  ]);
  assert(plainText('**GPT-4** [C#](https://example.com) tool_use').includes('GPT-4 C# tool_use'));
});

test('sparse scores match an independent dense calculation, including absent terms', async () => {
  const docs = ['a b b', 'a c', 'b a a c', 'd', ''];
  const rows = docs.map((s) => doc(s));
  const saved = JSON.parse(JSON.stringify(await serialize(rows)));
  const index = await prepare(rows, saved);
  assert(index.precomputed);
  assert.equal(saved.columns.b.length, 4);
  for (const word of ['a', 'b', 'c', 'd']) {
    const counts = docs.map((s) => s.split(' ').filter((w) => w === word).length);
    const df = counts.filter(Boolean).length;
    const idf = Math.log(1 + (5 - df + 0.5) / (df + 0.5));
    const scores = new Map(rank(index, word).map((h) => [h.id, h.score]));
    counts.forEach((n, i) => {
      const length = docs[i] ? docs[i].split(' ').length : 0;
      const expected = (idf * n) / (n + 1.2 * (0.25 + (0.75 * length) / 2));
      assert(Math.abs((scores.get(i) ?? 0) - expected) < 1e-7);
    });
  }
  assert.deepEqual(ids(index, 'b a'), ids(index, 'a b a'));
  assert.equal(rank(index, 'a b').length, 2);
  assert.deepEqual(ids(index, 'a', 1), ids(index, 'a').slice(0, 1));
});

test('rarity, length normalization and diminishing returns', () => {
  const score = (tf, length = 10, df = 2) => contribution(tf, length, 10, 20, df);
  assert(score(1) > score(1, 10, 15));
  assert(score(2, 5) > score(2, 20));
  assert(score(2) - score(1) > score(10) - score(9));
});

test('weighted fields, mixed AND, exact symbols, prefix fallback, empty and long input', async () => {
  const rows = [
    doc('agent'),
    { ...doc(''), description: 'agent' },
    { ...doc(''), tags: ['Agent'] },
    doc('', 'Agent'),
  ];
  assert.deepEqual(ids(await prepare(rows), 'agent'), [3, 2, 1, 0]);
  const idx = await prepare([
    doc('Claude 调度 Code 权限管理'),
    doc('Claude 权限'),
    doc('C++ 📚'),
    doc('x '.repeat(11000) + 'TailNeedle'),
    doc('constructor __proto__'),
  ]);
  assert.deepEqual(ids(idx, '权限管理 CLAUDE Code'), [0]);
  assert.deepEqual(ids(idx, 'Claude missing'), []);
  for (const q of ['C++', '📚']) assert.deepEqual(ids(idx, q), [2]);
  for (const q of ['TailNeedle', 'tailnee']) assert.deepEqual(ids(idx, q), [3]);
  assert.deepEqual(ids(idx, 'constructor'), [4]);
  assert.deepEqual(ids(idx, '   '), []);
  assert.deepEqual(ids(await prepare([]), 'test'), []);
  assert.deepEqual(ids(await prepare([doc('same'), doc('same')]), 'same'), [0, 1]);
});

test('symbol-only terms are required and column scope precedes fallback', async () => {
  const index = await prepare([doc('AI Agent GPT'), doc('AI Agent 📚 GPT-4')]);
  assert.deepEqual(ids(index, 'AI 📚'), [1]);
  assert.deepEqual(ids(index, 'AI 🚀'), []);
  assert.deepEqual(ids(index, 'GPT'), [0, 1]);
  assert.deepEqual(
    rank(index, 'GPT', Infinity, (id) => id === 1).map((h) => h.id),
    [1],
  );
});

test('adding an exact hit cannot hide a literal match across Chinese word boundaries', async () => {
  const rows = [doc('同样是让模型帮忙写代码 Harness'), doc('企业项目里同样成立 算力')];
  for (const saved of [undefined, await serialize(rows)]) {
    const index = await prepare(rows, saved);
    assert.deepEqual(ids(index, '同样').sort(), [0, 1]);
    assert.deepEqual(ids(index, '同样 Harness'), [0]);
    assert.deepEqual(ids(index, '同样 算力'), [1]);
    assert.deepEqual(ids(index, '同样 Missing'), []);
  }
});

test('attached and standalone symbols cannot silently disappear', async () => {
  const index = await prepare([doc('AI'), doc('AI📚'), doc('AI+'), doc('AI 📚'), doc('C++')]);
  assert.deepEqual(ids(index, 'AI📚'), [1]);
  assert.deepEqual(ids(index, 'AI 📚'), [1, 3]);
  assert.deepEqual(ids(index, 'AI+'), [2]);
  assert.deepEqual(ids(index, 'AI🚀'), []);
  assert.deepEqual(ids(index, 'C++'), [4]);
});

test('invalid or stale postings never resurrect withdrawn text', async () => {
  const stale = await serialize([doc('withdrawn')]);
  const fresh = await prepare([doc('live')], stale);
  assert(!fresh.precomputed);
  assert.deepEqual(ids(fresh, 'withdrawn'), []);
  stale.columns.withdrawn[0] = 99;
  assert(!(await prepare([doc('withdrawn')], stale)).precomputed);
});

for (const prefix of ['', 'en/'])
  test('published index and language parity ' + (prefix || 'zh'), async () => {
    const read = (name) => JSON.parse(readFileSync('dist/' + prefix + name + '.json', 'utf8'));
    const rows = read('search-index');
    const data = read('search-bm25');
    for (const key of ['articles', 'solutions']) {
      const selected = rows.filter((row) => !!row.commentKey === (key === 'articles'));
      assert(selected.every((row) => row.lang === (prefix ? 'en' : 'zh')));
      assert.deepEqual(data[key], JSON.parse(JSON.stringify(await serialize(selected))));
      assert((await prepare(selected, data[key])).precomputed);
    }
  });

import { splitSections } from '../src/lib/sections.mjs';
import { retrieval, searchBoth, chunkHits, saveChunks, packRow, unpackRows } from '../src/lib/chunks.mjs';

test('Markdown blocks, duplicate headings and inherited paths', () => {
  const text =
    '## Root\n\n~~~js\n## hidden\n~~~\n\n### Sub\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n- x\n- y\n\n### Sub\n\n尾部';
  const chunks = splitSections(
    text,
    [
      { depth: 2, slug: 'root' },
      { depth: 3, slug: 'sub' },
      { depth: 3, slug: 'sub-1' },
    ],
    8,
  );
  assert.deepEqual(
    chunks.map((c) => c.anchor),
    ['root', 'sub', 'sub', 'sub-1'],
  );
  assert.equal(chunks[1].path, 'Root › Sub');
  assert(chunks[0].text.includes('## hidden') && chunks[1].text.includes('| 1 | 2 |'));
  assert.equal(chunks[2].text, '- x\n- y');
  for (const c of chunks) assert.equal(text.slice(c.start, c.end), c.text);
});

test('RRF deduplicates, honors filters and preserves strict symbols', async () => {
  const row = {
    ...doc('权限 权限', 'Introduction'),
    chunks: ['权限', '权限'].map((text, i) => ({ text, path: '规则', anchor: '权限-' + i })),
  };
  const index = await retrieval([row], {});
  assert.equal(searchBoth(index, '权限').length, 1);
  assert.equal(decodeURIComponent(searchBoth(index, '权限')[0].fragment), '#权限-0');
  assert.equal(searchBoth(index, 'Introduction')[0].fragment, undefined);
  assert.equal(chunkHits(index, '权限', () => false).length, 0);
  assert.equal(chunkHits(index, '权限📚').length, 0);
  assert.equal(chunkHits(index, '权限是什么？').length, 2);
  assert.equal(chunkHits(index, 'What is unknownterm?').length, 0);
});

for (const prefix of ['', 'en/'])
  test('published passage anchors ' + prefix, async () => {
    const read = (name) => JSON.parse(readFileSync('dist/' + prefix + name + '.json'));
    const rows = unpackRows(read('search-index').filter((r) => r.commentKey));
    const data = read('search-bm25');
    assert.deepEqual(data.chunks, JSON.parse(JSON.stringify(await saveChunks(rows))));
    for (const row of rows) {
      const html = readFileSync('dist' + row.url + 'index.html', 'utf8');
      for (const c of row.chunks)
        if (c.anchor) assert(html.includes('id="' + c.anchor + '"'), row.url + c.anchor);
    }
  });

test('bilingual question detection, low coverage, literal symbols', async () => {
  const index = await retrieval([doc('权限 管理 permission policy C++'), doc('permission')], {});
  for (const q of ['如何管理权限', 'How do I manage permission policy']) {
    const hits = searchBoth(index, q);
    assert.deepEqual(
      hits.map((h) => h.id),
      [0],
    );
    assert.deepEqual(searchBoth(index, q + '？'), hits);
  }
  assert.equal(searchBoth(index, 'How do I use permission for telescope repair').length, 0);
  assert.equal(searchBoth(index, 'permission📚').length, 0);
  assert.equal(searchBoth(index, 'C++')[0].id, 0);
  assert.equal(searchBoth(index, 'How do I manage permission policy across teams')[0].weak, true);
});

test('up to three distinct anchors without extra RRF votes', async () => {
  const chunks = ['one', 'one', 'two', 'three', 'four'].map((anchor) => ({
    text: 'hello',
    path: 'Title',
    anchor,
  }));
  const index = await retrieval([{ ...doc('hello'), chunks }], {});
  const [hit] = searchBoth(index, 'hello');
  assert.equal(hit.fusion, 2 / 61);
  assert.deepEqual(
    hit.sections.map((c) => c.anchor),
    ['one', 'two', 'three'],
  );
  assert.deepEqual(
    searchBoth(index, 'hello', () => false),
    [],
  );
});

test('question operators and partial destination badge', async () => {
  const chunks = [{ anchor: 'a', path: 'A', text: 'alpha beta' }];
  const index = await retrieval([{ ...doc('alpha beta gamma delta C++ C#'), chunks }], {});
  for (const q of ['What is C++', 'How do I use C#?', '什么是C++'])
    assert.equal(searchBoth(index, q).length, 1);
  assert.equal(searchBoth(index, 'What is C++📚').length, 0);
  const hit = searchBoth(index, 'How to alpha beta gamma delta epsilon')[0];
  assert.equal(hit.fragment, '#a');
  assert(hit.weak && hit.sections[0].weak);
});

test('search handles display offsets and raw Markdown offsets in the same article', async () => {
  const text = '## One\n\nalpha\n\n## Two\n\n**beta**';
  const headings = ['one', 'two'].map((slug) => ({ slug, depth: 2 }));
  const chunks = splitSections(text, headings);
  const row = packRow({ ...doc('alpha beta'), chunks });
  const index = await retrieval(unpackRows([row]));
  const [first] = searchBoth(index, 'alpha');
  const [second] = searchBoth(index, 'beta');
  assert.deepEqual(first.chunk, { path: 'One', anchor: 'one', text: 'alpha', from: 0, to: 5 });
  assert.deepEqual(second.chunk, chunks[1]);
  assert.equal(text.slice(second.chunk.start, second.chunk.end), '**beta**');
  assert.deepEqual([first.fragment, second.fragment], ['#one', '#two']);
});

test('compact search passages round-trip repeated Unicode and inline Markdown', () => {
  const chunks = ['词🌿', '词🌿', '**bold**'].map((text) => ({ text, anchor: 'a', path: 'A' }));
  const row = { ...doc('词🌿 词🌿 bold'), chunks };
  const packed = packRow(row);
  assert.equal(packed.chunks[1].from, 4);
  assert.equal(packed.chunks[2].text, '**bold**');
  assert.deepEqual(
    unpackRows([packed])[0].chunks.map((c) => c.text),
    chunks.map((c) => c.text),
  );
  assert.deepEqual(unpackRows([row]), [row]);
  packed.chunks[0].to = 100;
  assert.throws(() => unpackRows([packed]));
});
