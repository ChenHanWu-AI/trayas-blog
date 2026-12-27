"""Replay fixed conversations and compare complete behavior between two versions of Echo.

Each step records the full request that would reach the model (every message, tool result and tool
definition), then what the reader sees: answer, receipt, edit state, address and edited DOM.
Model replies are fixtures. No key is used and nothing leaves this computer.

    python -B scripts/echo/replay.py --record FILE     on the old version
    python -B scripts/echo/replay.py --compare FILE    on the new version, same computer and browser

Recordings contain prompts and depend on local fonts. Keep them out of Git.
"""
import argparse
import difflib
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from request_fingerprint import ROOT, open_browser, preview

POST = '/harness/agent-runtime/'
SELECT = """selector => {
  const el = document.querySelector(selector), r = document.createRange()
  el.scrollIntoView({block: 'center', behavior: 'instant'})
  r.selectNodeContents(el); getSelection().removeAllRanges(); getSelection().addRange(r)
}"""


def upstream(body):
    """Return the messages and tools the provider receives, whichever side assembles them."""
    if any(m['role'] == 'system' for m in body['messages']):
        return {'messages': body['messages'], 'tools': body['tools']}
    from policy import assemble
    messages, tools = assemble(body)
    return {'messages': messages, 'tools': tools}


def call(name, **args):
    return {'content': None, 'tool_calls': [{'id': 'call-' + name, 'type': 'function',
            'function': {'name': name, 'arguments': json.dumps(args, ensure_ascii=False)}}]}


def say(text):
    return {'content': text}


def view(sent):
    """Latest view observed by the model in this request."""
    for message in reversed(sent['messages']):
        if message['role'] in ('user', 'tool') and message['content'].startswith('{'):
            found = json.loads(message['content']).get('view')
            if found:
                return found
    raise AssertionError('No view in request')


def edit(**change):
    def reply(sent):
        v = view(sent)
        target = change.get('target') or v.get('selected') or v['blocks'][0]['id']
        return call('edit_view', revision=v['revision'], changes=[{**change, 'target': target}])
    return reply


def undo(kind='last'):
    def reply(sent):
        v = view(sent)
        return call('edit_view', revision=v['revision'], undo=kind, changeId=v['recentEdits'][-1][0]['changeId'])
    return reply


class Session:
    def __init__(self, browser, base, api, width=1440):
        self.base, self.api = base, api
        self.steps, self.sent, self.replies, self.errors = [], [], [], []
        self.page = browser.new_page(viewport={'width': width, 'height': 850})
        self.page.set_default_timeout(15000)
        self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        self.page.route(api + '/**', self.fixture)

    def fixture(self, route):
        request = route.request
        headers = {'Access-Control-Allow-Origin': self.base, 'Access-Control-Allow-Headers': 'content-type',
                   'Access-Control-Allow-Methods': 'POST'}
        if request.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        if request.url == self.api + '/status':
            return route.fulfill(json={'model': True, 'voice': False}, headers=headers)
        if not self.replies:
            self.errors.append('Unexpected request')
            return route.abort()
        sent = upstream(request.post_data_json)
        self.sent.append(sent)
        reply = self.replies.pop(0)
        if reply == 'drop':
            return route.abort()
        return route.fulfill(json=reply(sent) if callable(reply) else reply, headers=headers)

    def visit(self, path):
        assert self.page.goto(self.base + path).ok
        self.page.wait_for_function("() => document.querySelector('.echo-mode')?.textContent")
        self.page.locator('.echo-toggle').click()

    def select(self, selector):
        self.page.evaluate(SELECT, selector)
        self.page.locator('.echo-quote').wait_for(state='visible')

    def ask(self, text, *replies):
        self.sent, self.replies = [], list(replies)
        field = self.page.locator('#echo-local input')
        field.fill(text)
        field.press('Enter')
        self.settle(text)

    def settle(self, label):
        last, stable = None, 0
        for _ in range(400):
            self.page.wait_for_timeout(50)
            try:
                seen = self.observe()
            except Exception:  # The document is being replaced.
                last, stable = None, 0
                continue
            busy = self.replies or seen['answer'] in ('', '处理中…', 'Working…')
            stable = stable + 1 if seen == last and not busy else 0
            last = seen
            if stable == 4:
                break
        else:
            raise AssertionError(f'{label}: did not settle. {last} {len(self.replies)} replies left')
        self.steps.append({'step': label, 'sent': self.sent, 'seen': last})

    def observe(self):
        return self.page.evaluate("""() => {
          const text = s => document.querySelector('#echo-local ' + s)?.textContent ?? ''
          return {
            path: location.pathname + location.hash,
            answer: text('output'), receipt: text('.echo-receipt'),
            state: document.querySelector('.echo-edit-state')?.dataset.state,
            undo: [...document.querySelectorAll('.echo-restore button')]
              .map(b => !b.hidden && !b.closest('.echo-restore').hidden),
            search: !document.querySelector('#search-modal')?.hidden,
            hidden: document.querySelectorAll('[data-echo-original]').length,
            edited: [...document.querySelectorAll('[data-echo-patch]')].map(e => e.outerHTML),
            styles: ['body', 'main', 'article.post'].map(s => document.querySelector(s)?.getAttribute('style')),
            pending: Object.keys(sessionStorage).some(k => k.startsWith('trayas.echo.pending')),
          }
        }""")

    def click(self, index):
        self.sent = []
        self.page.locator('.echo-restore button').nth(index).click()
        self.settle('button ' + str(index))


def history(s, prefix):
    s.visit(prefix + POST)
    s.ask('这篇讲什么？', say('讲如何验证补丁。'))
    s.ask('说得再简单点', say('先测，再改。'))
    s.select('article.post h2 + p')
    s.ask('解释这段', call('get_reading_context', offset=0), say('准备两篇文章对照。'))
    s.ask('为什么是两篇？', say('用来比较排序。'))


def editing(s, prefix):
    s.visit(prefix + POST)
    s.select('article.post h2 + p')
    s.ask('加粗', edit(style={'fontWeight': '700'}), say('已加粗。'))
    s.ask('再放大一点', edit(style={'fontSize': 22}), say('已放大。'))
    s.ask('翻译并替换', edit(replace='A <strong>translated</strong> paragraph.'), say('已替换。'))
    s.ask('在下面加注', edit(after='A separate note.'), say('已加注。'))
    s.ask('撤销刚才的', undo(), say('已撤销。'))
    s.ask('现在是什么样', call('get_reading_context', version='current', offset=0), say('译文加粗。'))
    s.click(0)
    s.click(2)


def refusals(s, prefix):
    s.visit(prefix + POST)
    s.select('article.post h2 + p')
    # One correction of the same value is allowed, then only a final answer.
    s.ask('换成蓝色', edit(style={'color': 'blue'}), edit(style={'color': '#164aa5'}), say('已换成蓝色。'))
    s.ask('换个颜色', edit(style={'color': '#eeeeee'}), edit(style={'fontWeight': '700'}))
    s.ask('用过期版本改', call('edit_view', revision=99, changes=[{'target': 'article', 'style': {'fontSize': 20}}]))
    s.ask('撤销失败的那次', undo())
    s.ask('改个不存在的', edit(target='b999', style={'fontWeight': '700'}))
    s.ask('谎称修改', say('已把正文字号改为24px。'))
    s.ask('坏回复', {'content': None, 'tool_calls': [{'id': '', 'type': 'function', 'function': {}}]})
    s.ask('两个调用', {'content': None, 'tool_calls': call('list_series')['tool_calls'] * 2})


def tools(s, prefix):
    s.visit(prefix + POST)
    same = call('get_current_article')
    s.ask('重复读取', same, same, same, say('已有结果。'))
    s.ask('空洞的完成', call('list_columns'), say('已完成'), say('共有若干栏目。'))
    s.ask('反复要求唤醒', call('get_current_article'), say('请先以 Echo 开头重说。'), say('没有需要修改的内容。'))
    s.ask('读不存在的小节', call('get_section_content', id='missing'), say('没有这一节。'))
    s.ask('读原文', call('get_article_content', version='original'), say('读完了。'))
    s.ask('滚到小节', lambda sent: call('jump_to_section', id=s.page.locator('#toc-list a').last.get_attribute('href')[1:]),
          say('到了。'))
    s.ask('搜不到就乱开', call('open_search', query='zzqxv'), call('open_article', url=prefix + POST))


def navigation(s, prefix):
    other = 'zh' if prefix else 'en'
    s.visit(prefix + '/')
    s.ask('打开那个目录', say('要打开哪个目录？'))
    s.ask('标签页，然后换语言', call('navigate_page', page='tags', continuesPrevious=True),
          call('switch_language', language=other, expectedPage='tags'), say('到了。'))
    s.ask('我在哪', say('标签页。'))
    s.visit(prefix + '/')
    s.ask('错误的前置页', call('switch_language', language=other, expectedPage='series'))
    s.ask('打开文章', call('list_series'), call('open_article', url=prefix + POST), say('已打开。'))


def failures(s, prefix):
    s.visit(prefix + POST)
    s.ask('断线', 'drop')
    s.select('article.post h2 + p')
    # A committed edit must survive a lost final reply, and the next turn must know.
    s.ask('修改后断线', edit(style={'fontWeight': '700'}), 'drop')
    s.ask('刚才成功了吗', say('加粗已生效。'))
    s.ask('服务报错', {'error': 'Response truncated'})


def compact(s, prefix):
    """Small context window: summary request, retained tail, read-only and ordinary voice prompts."""
    s.visit(prefix + POST)
    s.sent, s.replies = [], [say('本页按大学英语四级难度。'), say('观察'), say('IGNORE'), say('失败的摘要' * 3000), say('保留尾部')]
    result = s.page.evaluate("""async () => {
      const {pageMemory} = await import('/src/lib/echo/context.ts')
      const {agent} = await import('/src/lib/echo/agent.ts').catch(() => import('/src/lib/echo/g2.ts'))
      const noop = () => {}, signal = new AbortController().signal, answers = []
      const full = () => {
        const memory = pageMemory({window: 12500, reserve: 1024, minTail: 200, maxTail: 600})
        memory.remember('本页解释按大学英语四级难度', '好')
        for (let i = 0; i < 48; i++) memory.remember('复习' + i, '阅读背景'.repeat(80))
        return memory
      }
      const echo = agent(async () => [], noop, () => false, noop, noop, noop, noop, noop)
      const memory = full()
      answers.push(await echo.start('解释', '', memory, signal, false))
      answers.push(await echo.start('背景对话', '', memory, signal, false, '', undefined, true))
      answers.push(await echo.start('再解释', '', full(), signal, true))
      return [answers, JSON.stringify(memory.read())]
    }""")
    assert not s.replies, 'Compaction made an unexpected number of requests'
    s.steps.append({'step': 'compact', 'sent': s.sent, 'seen': result})


SCENARIOS = {f.__name__: f for f in (history, editing, refusals, tools, navigation, failures, compact)}


def replay(base, api, prefix, width):
    recorded = {}
    with open_browser() as browser:
        for name, scenario in SCENARIOS.items():
            session = Session(browser, base, api, width)
            key = name + (prefix or '/zh')
            try:
                scenario(session, prefix)
            except Exception as error:
                raise RuntimeError(f'{key} after {[x["step"] for x in session.steps]}') from error
            if session.errors:
                raise RuntimeError(f'{key}: {session.errors}')
            recorded[key] = json.loads(json.dumps(session.steps).replace(base, 'http://preview'))
            session.page.close()
    return recorded


def run():
    # Chinese on a desktop viewport and English on a phone, each in its own browser.
    with preview() as (base, api), ThreadPoolExecutor(2) as pool:
        parts = [pool.submit(replay, base, api, *args) for args in (('', 1440), ('/en', 390))]
        return {k: v for part in parts for k, v in part.result().items()}


def expand(value):
    """Decode JSON carried inside message content so a difference points at the actual field."""
    if isinstance(value, dict):
        return {k: expand(v) for k, v in value.items()}
    if isinstance(value, list):
        return [expand(v) for v in value]
    if isinstance(value, str) and value[:1] == '{':
        try:
            return expand(json.loads(value))
        except ValueError:
            return value
    return value


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--record', type=Path)
    group.add_argument('--compare', type=Path)
    args = parser.parse_args()
    file = (args.record or args.compare).resolve()
    if args.record and file.is_relative_to(ROOT):
        parser.error('Record outside the repository.')
    current = run()
    steps = sum(len(v) for v in current.values())
    turns = sum(len(x['sent']) for v in current.values() for x in v)
    if args.record:
        file.write_text(json.dumps(current, ensure_ascii=False), encoding='utf8')
        print(f'Recorded {len(current)} scenarios, {steps} steps, {turns} model requests')
    else:
        before = json.loads(file.read_text(encoding='utf8'))
        if before != current:
            def lines(data):
                return json.dumps(expand(data), ensure_ascii=False, indent=1).splitlines()
            for key in sorted(before.keys() | current.keys()):
                if before.get(key) != current.get(key):
                    print('\n'.join(list(difflib.unified_diff(lines(before.get(key)), lines(current.get(key)),
                                                              key + ' before', key + ' after', n=2))[:60]))
            sys.exit('Behavior changed')
        print(f'PASS {len(current)} scenarios, {steps} steps and {turns} model requests are identical')
