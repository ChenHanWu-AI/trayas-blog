import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { tokenize, plainText, prepare, serialize, rank, contribution } from '../src/lib/bm25s.mjs'

const doc = (body, title = '') => ({ title, body, tags: [], description: '' })
const ids = (index, query, limit) => rank(index, query, limit).map(hit => hit.id)

test('Chinese segmentation, mixed scripts, compatibility and identifiers', () => {
  assert.deepEqual(tokenize('上下文压缩机制'), ['上下文','压缩','机制'])
  assert.deepEqual(tokenize('Ａｇｅｎｔ权限管理 C++ C# Node.js GPT-4 KV Cache tool_use café'),
    ['agent','权限','管理','c++','c#','node.js','gpt-4','kv','cache','tool_use','café'])
  assert(plainText('**GPT-4** [C#](https://example.com) tool_use').includes('GPT-4 C# tool_use'))
})

test('sparse scores match an independent dense calculation, including absent terms', async () => {
  const docs = ['a b b', 'a c', 'b a a c', 'd', '']
  const rows = docs.map(s => doc(s))
  const saved = JSON.parse(JSON.stringify(await serialize(rows)))
  const index = await prepare(rows, saved)
  assert(index.precomputed)
  assert.equal(saved.columns.b.length, 4)
  for (const word of ['a','b','c','d']) {
    const counts = docs.map(s => s.split(' ').filter(w => w === word).length)
    const df = counts.filter(Boolean).length
    const idf = Math.log(1 + (5 - df + .5) / (df + .5))
    const scores = new Map(rank(index, word).map(h => [h.id, h.score]))
    counts.forEach((n, i) => {
      const length = docs[i] ? docs[i].split(' ').length : 0
      const expected = idf * n / (n + 1.2 * (.25 + .75 * length / 2))
      assert(Math.abs((scores.get(i) ?? 0) - expected) < 1e-7)
    })
  }
  assert.deepEqual(ids(index, 'b a'), ids(index, 'a b a'))
  assert.equal(rank(index, 'a b').length, 2)
  assert.deepEqual(ids(index, 'a', 1), ids(index,'a').slice(0,1))
})

test('rarity, length normalization and diminishing returns', () => {
  const score = (tf, length = 10, df = 2) => contribution(tf, length, 10, 20, df)
  assert(score(1) > score(1, 10, 15))
  assert(score(2, 5) > score(2, 20))
  assert(score(2) - score(1) > score(10) - score(9))
})

test('weighted fields, mixed AND, exact symbols, prefix fallback, empty and long input', async () => {
  const rows = [doc('agent'), {...doc(''),description:'agent'}, {...doc(''),tags:['Agent']},doc('','Agent')]
  assert.deepEqual(ids(await prepare(rows), 'agent'), [3,2,1,0])
  const idx = await prepare([doc('Claude 调度 Code 权限管理'), doc('Claude 权限'), doc('C++ 📚'),
    doc('x '.repeat(11000) + 'TailNeedle'),doc('constructor __proto__')])
  assert.deepEqual(ids(idx, '权限管理 CLAUDE Code'), [0])
  assert.deepEqual(ids(idx, 'Claude missing'), [])
  for (const q of ['C++','📚']) assert.deepEqual(ids(idx,q), [2])
  for (const q of ['TailNeedle','tailnee']) assert.deepEqual(ids(idx,q), [3])
  assert.deepEqual(ids(idx,'constructor'), [4])
  assert.deepEqual(ids(idx,'   '), [])
  assert.deepEqual(ids(await prepare([]),'test'), [])
  assert.deepEqual(ids(await prepare([doc('same'),doc('same')]), 'same'), [0,1])
})

test('symbol-only terms are required and column scope precedes fallback', async () => {
  const index = await prepare([doc('AI Agent GPT'), doc('AI Agent 📚 GPT-4')])
  assert.deepEqual(ids(index, 'AI 📚'), [1])
  assert.deepEqual(ids(index, 'AI 🚀'), [])
  assert.deepEqual(ids(index, 'GPT'), [0,1])
  assert.deepEqual(rank(index, 'GPT', Infinity, id => id === 1).map(h => h.id), [1])
})

test('adding an exact hit cannot hide a literal match across Chinese word boundaries', async () => {
  const rows = [doc('同样是让模型帮忙写代码 Harness'), doc('企业项目里同样成立 算力')]
  for (const saved of [undefined, await serialize(rows)]) {
    const index = await prepare(rows, saved)
    assert.deepEqual(ids(index, '同样').sort(), [0,1])
    assert.deepEqual(ids(index, '同样 Harness'), [0])
    assert.deepEqual(ids(index, '同样 算力'), [1])
    assert.deepEqual(ids(index, '同样 Missing'), [])
  }
})

test('attached and standalone symbols cannot silently disappear', async () => {
  const index = await prepare([doc('AI'),doc('AI📚'),doc('AI+'),doc('AI 📚'),doc('C++')])
  assert.deepEqual(ids(index,'AI📚'), [1])
  assert.deepEqual(ids(index,'AI 📚'), [1,3])
  assert.deepEqual(ids(index,'AI+'), [2])
  assert.deepEqual(ids(index,'AI🚀'), [])
  assert.deepEqual(ids(index,'C++'), [4])
})

test('invalid or stale postings never resurrect withdrawn text', async () => {
  const stale = await serialize([doc('withdrawn')])
  const fresh = await prepare([doc('live')], stale)
  assert(!fresh.precomputed)
  assert.deepEqual(ids(fresh,'withdrawn'), [])
  stale.columns.withdrawn[0] = 99
  assert(!(await prepare([doc('withdrawn')], stale)).precomputed)
})

for (const prefix of ['', 'en/']) test('published index and language parity ' + (prefix || 'zh'), async () => {
  const read = name => JSON.parse(readFileSync('dist/' + prefix + name + '.json','utf8'))
  const rows = read('search-index')
  const data = read('search-bm25')
  for (const key of ['articles','solutions']) {
    const selected = rows.filter(row => !!row.commentKey === (key === 'articles'))
    assert(selected.every(row => row.lang === (prefix ? 'en' : 'zh')))
    assert.deepEqual(data[key], JSON.parse(JSON.stringify(await serialize(selected))))
    assert((await prepare(selected, data[key])).precomputed)
  }
})
