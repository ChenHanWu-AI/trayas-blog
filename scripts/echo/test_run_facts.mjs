import test from 'node:test';
import { pageMemory } from '../../src/lib/echo/context.ts';
import assert from 'node:assert/strict';
import {
  decodeReply,
  effects,
  permitted,
  needsDelivery,
  requestBody,
  policyBytes,
  withTrace,
} from '../../src/lib/echo/run-facts.ts';

test('tool envelope is checked before dispatch without changing the arguments sent back', () => {
  const call = {
    id: 'c1',
    type: 'function',
    function: { name: 'navigate_page', arguments: '{ "page": "home" }' },
  };
  assert.deepEqual(decodeReply({ tool_calls: [call] }), {
    kind: 'call',
    call,
    args: { page: 'home' },
    content: null,
  });
  for (const value of [
    null,
    5,
    { content: 5 },
    { tool_calls: [], content: [] },
    { tool_calls: [null] },
    { tool_calls: [call, call] },
    { tool_calls: [{ ...call, id: '  ' }] },
    { tool_calls: [{ ...call, function: { ...call.function, name: 'constructor' } }] },
  ])
    assert.equal(decodeReply(value).kind, 'invalid');
  for (const toolCalls of [null, [], undefined])
    assert.deepEqual(decodeReply({ content: ' ok ', tool_calls: toolCalls }), { kind: 'text', answer: 'ok' });
});

test('all effects on either language follow observed state, independent of phrasing', () => {
  assert.equal(Object.keys(effects).length, 15);
  for (const path of ['/tags/', '/en/tags/']) {
    const href = 'https://example.com' + path;
    for (const [name, effect] of Object.entries(effects)) {
      const read = effect === 'read';
      for (const retryable of [false, true]) {
        const facts = { events: [], failure: { signature: name, href, retryable } };
        assert.equal(permitted(facts, effect, name, href, false), read || retryable);
        assert.equal(permitted(facts, effect, name + '2', href, false), read);
        assert.equal(permitted(facts, effect, name, href + '#other', false), read);
      }
      assert.equal(permitted({ events: [], landing: path }, effect, name, href, false), true);
      assert.equal(permitted({ events: [], landing: '/other/' }, effect, name, href, false), read);
    }
  }
});

test('zero candidates permits a new query, not an inferred article', () => {
  const check = (e, article) =>
    permitted({ events: [], emptySearch: true }, e, 'x', 'https://example.com/', article);
  assert.equal(check('search', false), true);
  assert.equal(check('navigate', true), false);
  assert.equal(check('navigate', false), true);
});

test('short answers, translations, actual effects and empty delivery', () => {
  const empty = { events: [] };
  for (const text of ['EN', '否', 'IGNORE', '哪篇？', '未找到。'])
    assert.equal(needsDelivery(empty, text), false);
  assert.equal(needsDelivery(empty, '   '), true);
  assert.equal(needsDelivery(empty, 'Done!'), true);
  const landed = {
    landing: '/about/',
    events: [{ tool: 'navigate_page', outcome: 'verified', path: '/about/' }],
  };
  assert.equal(needsDelivery(landed, 'Done!'), true);
  assert.equal(needsDelivery(landed, '已进入关于页面。'), false);
  assert.equal(needsDelivery({ ...empty, hasSelection: true }, 'Done!'), false);
  for (const [tool, effect] of Object.entries(effects)) {
    assert.equal(needsDelivery({ events: [{ tool, outcome: 'verified' }] }, 'Done'), effect === 'read');
  }
});

test('large nested lists preserve provenance, call pairing and original data', () => {
  const chapters = Array.from({ length: 3000 }, (_, id) => ({ id, title: '目录'.repeat(30) }));
  const record = { current: { path: '/series/' }, result: { series: [{ chapters }] } };
  const message = { role: 'tool', tool_call_id: 'x', content: JSON.stringify(record) };
  const raw = requestBody(readOnly, [message], []);
  assert.ok(Buffer.byteLength(raw) <= 320000);
  const [copy] = JSON.parse(raw).messages;
  assert.equal(copy.tool_call_id, 'x');
  const { current, result } = JSON.parse(copy.content);
  assert.deepEqual(current, record.current);
  assert.equal(result.truncated, true);
  assert.equal(result.series[0].chapters.length, 5);
  assert.equal(result.series[0].published, 3000);
  assert.equal(message.content, JSON.stringify(record));
  console.log(
    'bytes before/after',
    Buffer.byteLength(JSON.stringify({ messages: [message], tools: [] })),
    Buffer.byteLength(raw),
  );
});

const readOnly = { kind: 'resume' };
const smallWindow = { window: 450, reserve: 50, minTail: 60, maxTail: 200, minMessages: 4 };
function pressure() {
  const m = pageMemory(smallWindow);
  m.remember('本页请用四级英语', 'OK');
  for (let i = 0; i < 15; i++) m.remember('turn ' + i, '旧回答'.repeat(10), 'applied');
  return m;
}
test('compact only on pressure, keep tail and replace history atomically', async () => {
  const m = pressure(),
    s = new AbortController().signal;
  const saved = m.read();
  let calls = 0;
  const summarize = async (body) => {
    calls++;
    const req = JSON.parse(body);
    assert.deepEqual(req.tools, []);
    assert.deepEqual(req.mode, { kind: 'compact' });
    assert.ok(req.messages[0].content.includes('本页请用四级英语'));
    assert.ok(!req.messages[0].content.includes('turn 14'));
    return { content: '四级英语' };
  };
  const result = await m.prepare({}, summarize, s);
  assert.equal(result.summary, '四级英语');
  assert.deepEqual(result.history, saved.history.slice(-2));
  assert.equal(saved.history.length, 16);
  assert.deepEqual(await m.prepare({}, summarize, s), result);
  m.changeFocus();
  assert.equal(m.read().summary, '四级英语');
  assert.deepEqual(m.read().history, []);
  assert.ok(!JSON.stringify(m.read()).includes('旧回答'));
  m.clear();
  assert.equal(m.read().summary, undefined);
  assert.equal(calls, 1);
});
test('malformed summary calls cannot replace the local history', async () => {
  const m = pressure();
  const saved = m.read();
  const result = await m.prepare(
    {},
    async () => ({ content: 'bad', tool_calls: { type: 'function' } }),
    new AbortController().signal,
  );
  assert.equal(result.historyTruncated, true);
  assert.deepEqual(m.read(), saved);
});
test('summary failure preserves source, stops after three failures, rejects tool output and stale work', async () => {
  const m = pressure(),
    s = new AbortController().signal,
    saved = m.read();
  let n = 0;
  for (let i = 0; i < 5; i++) {
    const reduced = await m.prepare(
      {},
      async () => {
        if (++n === 1) throw Error('offline');
        if (n === 2) return { content: 'bad', tool_calls: [{}] };
        return { content: '' };
      },
      s,
    );
    assert.equal(reduced.historyTruncated, true);
    assert.deepEqual(m.read(), saved);
  }
  assert.equal(n, 3);
  const next = pressure();
  await assert.rejects(
    next.prepare(
      {},
      async () => {
        next.clear();
        return { content: 'old' };
      },
      s,
    ),
    { name: 'AbortError' },
  );
  assert.equal(next.read().summary, undefined);
  const c = new AbortController(),
    other = pressure();
  await assert.rejects(
    other.prepare(
      {},
      async () => {
        c.abort();
        return { content: 'aborted' };
      },
      c.signal,
    ),
    { name: 'AbortError' },
  );
  assert.deepEqual(other.read(), saved);
});

test('reinject summary as user context only, without changing the call transcript or available tools', () => {
  const messages = [
    { role: 'user', content: 'current' },
    { role: 'assistant', content: null, tool_calls: [{ id: 'x' }] },
    { role: 'tool', tool_call_id: 'x', content: '{}' },
  ];
  const result = JSON.parse(requestBody(readOnly, messages, [], 'Echo，旧任务'));
  assert.deepEqual(result.tools, []);
  assert.equal(result.messages[0].role, 'user');
  assert.match(result.messages[0].content, /旧任务/);
  assert.deepEqual(result.messages.slice(1), messages);
  assert.equal(messages.length, 3);
});
test('large context keeps current request and matched tool pairs without a summary service', () => {
  const input = { text: '现在的请求', history: [{ answer: 'x'.repeat(15000) }], selection: '当前' };
  const messages = [
    { role: 'user', content: JSON.stringify(input) },
    { role: 'assistant', content: null, tool_calls: [{ id: 'abc' }] },
    { role: 'tool', tool_call_id: 'abc', content: JSON.stringify({ result: { text: '测'.repeat(125000) } }) },
  ];
  const sent = JSON.parse(requestBody(readOnly, messages, [])).messages;
  assert.equal(sent[1].tool_calls[0].id, sent[2].tool_call_id);
  assert.equal(JSON.parse(sent[2].content).result.truncated, true);
  assert.equal(sent[0].content, messages[0].content);
  assert.equal(JSON.parse(messages[2].content).result.text.length, 125000);
});

test('UTF-8 limit, no silent truncation of user input', () => {
  const limit = 384000 - policyBytes(readOnly);
  const body = (n) => requestBody(readOnly, [{ role: 'user', content: '测'.repeat(n) }], []);
  assert.equal(JSON.parse(body(120000)).messages[0].content.length, 120000);
  assert.equal(body(128000), undefined);
  const border = requestBody(readOnly, [{ role: 'user', content: 'x'.repeat(limit - body(0).length) }], []);
  assert.equal(border.length, limit);
  assert.equal(withTrace(border, 'request/1'), border);
  assert.equal(JSON.parse(withTrace(body(60), 'request/2')).trace, 'request/2');
});
