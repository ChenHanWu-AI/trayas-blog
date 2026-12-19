import assert from 'node:assert/strict';
import { pairErrors, TAG_PAIRS, REVERSE_TAG_PAIRS } from '../src/lib/pairs.mjs';

const post = (tags, draft = false) => ({ id: 'models/example', data: { tags, draft } });
const zh = post(['观点', 'AI Agent']);
const en = post(['AI Agent', 'Opinion']);
assert.deepEqual(pairErrors([zh], [en]), []);
assert.deepEqual(pairErrors([post([], true)], []), []);
for (const [left,right] of [
  [[zh], []], [[], [en]], [[zh], [post([], true)]],
  [[zh], [post(['Opinion'])]], [[zh], [post(['Opinion', 'Agent'])]],
  [[post(['观点','观点'])], [post(['Opinion','Opinion'])]],
  [[post(['未登记'])], [post(['Unregistered'])]],
]) assert.ok(pairErrors(left,right).length);
for (const [key,value] of Object.entries(TAG_PAIRS)) assert.equal(REVERSE_TAG_PAIRS[value],key);
console.log('Bilingual publication and tag tests OK');
