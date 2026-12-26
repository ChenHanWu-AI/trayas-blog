import assert from 'node:assert/strict';
import { pairErrors, TAG_PAIRS, REVERSE_TAG_PAIRS } from '../src/lib/pairs.mjs';

const post = (tags, draft = false) => ({ id: 'models/example', data: { tags, draft } });
// Forks can replace the entire sample glossary, even with an empty list.
const keys = Object.keys(TAG_PAIRS);
const zh = post(keys);
const en = post(keys.map((key) => TAG_PAIRS[key]).reverse());
assert.deepEqual(pairErrors([zh], [en]), []);
assert.deepEqual(pairErrors([post([], true)], []), []);
for (const [left, right] of [
  [[zh], []],
  [[], [en]],
  [[zh], [post([], true)]],
  [[zh], [post([...en.data.tags, ''])]],
  [[post([''])], [post([])]],
])
  assert.ok(pairErrors(left, right).length);
for (const [key, value] of Object.entries(TAG_PAIRS)) {
  assert.equal(REVERSE_TAG_PAIRS[value], key);
  assert.ok(pairErrors([post([key, key])], [post([value, value])]).length);
  assert.ok(pairErrors([post([key])], [post([])]).length);
}
console.log('Bilingual publication and tag tests OK');
