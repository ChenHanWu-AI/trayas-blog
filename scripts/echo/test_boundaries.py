"""Synthetic messages, real local editor and DOM. No microphone or external service."""
import json
import os
import re
import unittest

from playwright.sync_api import expect, sync_playwright
from policy import TOOLS
from test_browser import API, BASE, POST, action, received


def change(rev, size):
    return action('edit_view', revision=rev, changes=[dict(target='article', style=dict(fontSize=size))])


class Boundaries(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        pw = sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        cls.browser = pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL') or None)
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.page = self.browser.new_page()
        self.addCleanup(self.page.close)
        self.page.set_default_timeout(8000)
        self.page.route(API + '/**', self.route)
        self.panel = self.page.locator('#echo-local')
        self.output = self.panel.locator('output')
        self.article = self.page.locator('article.post')
        self.requests = []
        self.replies = []

    def route(self, route):
        headers = {'Access-Control-Allow-Origin': BASE, 'Access-Control-Allow-Headers': 'content-type',
                   'Access-Control-Allow-Methods': 'POST'}
        if route.request.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        if route.request.url == API + '/status':
            return route.fulfill(json=dict(model=True, voice=False), headers=headers)
        if route.request.url != API + '/turn' or not self.replies:
            return route.abort()
        self.requests.append(received(route.request.post_data_json))
        route.fulfill(json=self.replies.pop(0), headers=headers)

    def visit(self, prefix=''):
        self.page.goto(BASE + prefix + POST)
        expect(self.panel.locator('.echo-mode')).not_to_be_empty()
        self.panel.locator('.echo-toggle').click()

    def ask(self, *items):
        self.requests.clear()
        self.replies = list(items)
        field = self.panel.locator('input')
        field.fill('Fixture')
        field.press('Enter')
        expect(self.output).not_to_have_text(re.compile(r'^(处理中…|Working…)?$'))
        self.assertEqual(len(self.requests), len(items))
        self.assertFalse(self.replies)

    def test_call(self):
        for fault in ('missing_id', 'bad_type', 'missing_function', 'bad_json', 'array', 'multiple', 'non_list', 'empty'):
            with self.subTest(fault=fault):
                self.visit()
                self.ask(change(0, 19), dict(content='ok'))
                first = json.loads(self.requests[-1]['messages'][-1]['content'])['result']['changeId']
                msg = change(1, 23)
                call = msg['tool_calls'][0]
                if fault == 'missing_id':
                    del call['id']
                elif fault == 'bad_type':
                    call['type'] = 'unknown'
                elif fault == 'missing_function':
                    del call['function']
                elif fault == 'multiple':
                    msg['tool_calls'].append(action('open_search', query='Harness')['tool_calls'][0])
                elif fault == 'non_list':
                    msg['tool_calls'] = {'0': call, 'length': 1}
                elif fault == 'empty':
                    call['function']['arguments'] = '{}'
                else:
                    call['function']['arguments'] = '{' if fault == 'bad_json' else '[]'
                self.ask(msg)
                self.assertNotIn('Error', self.output.inner_text())
                self.assertEqual(self.article.evaluate('el=>getComputedStyle(el).fontSize'), '19px')
                self.ask(action('edit_view', revision=1, undo='last', changeId=first))
                view = json.loads(self.requests[0]['messages'][1]['content'])['view']
                self.assertTrue(view['failedEdit'])
                self.assertEqual(view['undoDepth'], 1)
                expect(self.article).to_have_css('font-size', '19px')
                self.panel.locator('.echo-restore button').first.click()
                expect(self.article).not_to_have_css('font-size', '19px')

    def test_optional_fields(self):
        for operation in ('replace', 'after'):
            for value in (False, None, ''):
                with self.subTest(operation=operation, value=value):
                    self.visit()
                    self.ask(change(0, 19), dict(content='ok'))
                    self.article.locator('template[data-body-start] ~ p').first.evaluate(
                        "el => el.scrollIntoView({block:'center', behavior:'instant'})")
                    self.ask(dict(content='inspect'))
                    target = json.loads(self.requests[0]['messages'][1]['content'])['view']['blocks'][0]['id']
                    invalid = {'target': target, operation: 'Not applied', 'style': value}
                    self.ask(action('edit_view', revision=1, changes=[invalid]))
                    expect(self.panel.locator('.echo-edit-state')).to_have_attribute('data-state', 'rejected')
                    expect(self.article.locator('[data-echo-patch]')).to_have_count(0)
                    self.ask(dict(content='next'))
                    view = json.loads(self.requests[0]['messages'][1]['content'])['view']
                    self.assertEqual((view['revision'], view['undoDepth'], view['failedEdit']), (1, 1, True))
                    self.ask(action('edit_view', revision=1, changes=[{'target': target, operation: 'valid'}]),
                             dict(content='ok'))
                    expect(self.article.locator('[data-echo-patch]')).to_have_text('valid')

    def test_signature(self):
        self.visit()
        self.ask(change(0, 19), dict(content='ok'))
        self.ask(action('edit_view', revision=1, changes=[dict(target='article', toString='invalid')]))
        self.assertNotIn('TypeError', self.output.inner_text())
        self.ask(action('edit_view', revision=1, undo='last', changeId=1))
        expect(self.article).to_have_css('font-size', '19px')

    def test_continuation(self):
        for name, args in [('navigate_page', {'page': 'about'}), ('open_article', {'url': '/compute/latency/'})]:
            with self.subTest(name=name):
                self.visit()
                self.ask(change(0, 19), dict(content='ok'))
                self.ask(action(name, continuesPrevious='false', **args))
                self.assertEqual(self.page.url, BASE + POST)
                expect(self.article).to_have_css('font-size', '19px')
                self.ask(action('edit_view', revision=1, undo='last', changeId=1), dict(content='undo ok'))
                expect(self.article).not_to_have_css('font-size', '19px')

    def test_read_failure(self):
        self.visit('/en')
        self.ask(change(0, 19), dict(content='ok'))
        msg = action('get_current_article')
        msg['tool_calls'][0]['function']['arguments'] = '{'
        self.ask(msg)
        self.assertNotIn('Error', self.output.inner_text())
        self.ask(action('edit_view', revision=1, undo='last', changeId=1), dict(content='ok'))
        expect(self.article).not_to_have_css('font-size', '19px')

    def test_transaction(self):
        self.visit()
        for fault in (1, 0):
            with self.subTest(fault=fault):
                result = self.page.evaluate("""async fault => {
                  const {createView} = await import('/src/lib/echo/editor.ts')
                  const view = createView(document.querySelector('article'), depth => {
                    if (depth === fault) throw Error('detached UI')
                  })
                  const read = () => {
                    const s = view.snapshot()
                    return [s.revision, s.undoDepth, s.recentEdits.flat().map(e=>e.changeId), s.background]
                  }
                  view.begin()
                  const initial = read()
                  const a = view.edit({revision:0,changes:[{target:'page',style:{backgroundColor:'#14212a'}}]})
                  const after = read()
                  const b = view.edit({revision:1,undo:'last',changeId:1})
                  return [initial, a.changeId, after, b.restored, read()]
                }""", fault)
                initial, change_id, after, restored, final = result
                self.assertEqual((change_id, restored), (1, True))
                self.assertEqual(after, [1, 1, [1], 'rgb(20, 33, 42)'])
                self.assertEqual(final, [2, 0, [], initial[-1]])

    def test_tool_contract(self):
        """Server definitions must describe the tools and values this page really accepts."""
        self.visit()
        registered, rules = self.page.evaluate("""async () => {
          const {provideTools} = await import('/src/lib/webmcp.ts')
          const {styleRules} = await import('/src/lib/echo/edit-rules.ts')
          const tools = []
          provideTools(async () => [], () => {}, {registerTool: t => {tools.push(t)}}, () => {})
          return [JSON.parse(JSON.stringify(tools)), styleRules]
        }""")
        private = {'version', 'target', 'structure', 'offset', 'continuesPrevious', 'expectedPage'}
        # The fixture article belongs to a series, so every page tool may appear here.
        self.assertEqual({t['name'] for t in registered} | {'edit_view'} | {'navigate_chapter'}, set(TOOLS))
        for tool in registered:
            with self.subTest(tool=tool['name']):
                server = TOOLS[tool['name']]['function']
                self.assertTrue(server['description'].startswith(tool['description'] + ' '))
                schema, page = server['parameters'], tool['inputSchema']
                fields = {k: v for k, v in schema['properties'].items() if k not in private}
                self.assertEqual(fields, page['properties'])
                self.assertEqual([k for k in schema['required'] if k not in private], page['required'])
        style = TOOLS['edit_view']['function']['parameters']['properties']['changes']['items']['properties']['style']
        strip = lambda schema: {k: v for k, v in schema.items() if k != 'description'}
        self.assertEqual({k: strip(v) for k, v in style['properties'].items()}, rules)

    def test_receipt(self):
        self.visit()
        self.replies = [change(0, 19), dict(content='IGNORE')]
        result = self.page.evaluate("""async () => {
          const {agent} = await import('/src/lib/echo/agent.ts')
          const {newTrace} = await import('/src/lib/echo/run.ts')
          const {pageMemory} = await import('/src/lib/echo/context.ts')
          const noop=()=>{}, fail=()=>{throw Error('detached')}
          const trace=newTrace()
          const e=agent(noop,noop,()=>false,noop,fail,noop,noop,fail,fail)
          const reply=await e.start('edit','',pageMemory(),new AbortController().signal,
                                    true,'',undefined,false,trace)
          return [trace.confirmed,reply.answer]
        }""")
        self.assertEqual(len(self.requests), 2)
        self.assertEqual(result[0], result[1])
        self.assertIn('19px', result[0])
        expect(self.article).to_have_css('font-size', '19px')

    def test_remount(self):
        for width in (1440, 390):
            with self.subTest(width=width):
                self.page.set_viewport_size(dict(width=width, height=850))
                self.visit('/en')
                self.ask(change(0, 19), dict(content='OverlayProbe7342'))
                expect(self.output).to_have_text('OverlayProbe7342')
                # Simulate an answer beside the reading position without inserting it in the article.
                observed = self.panel.evaluate("""async root => {
                  const {bodyText} = await import('/src/lib/webmcp-content.ts')
                  const {createView} = await import('/src/lib/echo/editor.ts')
                  const article = document.querySelector('article.post')
                  const range = document.createRange()
                  range.selectNodeContents(article.querySelector('p'))
                  const answer = root.querySelector('output')
                  const anchor = range.getBoundingClientRect()
                  const note = document.createElement('div')
                  note.style.cssText = 'position:fixed;left:8px;top:' + Math.max(0,anchor.bottom) + 'px'
                  root.querySelector('section').append(note)
                  note.append(answer)
                  const moved = answer.innerText
                  for (const el of root.querySelectorAll('output,.echo-receipt,.echo-edit-state'))
                    el.replaceWith(el.cloneNode(false))
                  await Promise.resolve()
                  return [moved, root.closest('main') === null,
                    [bodyText(article).text,bodyText(article,undefined,true).text,
                     JSON.stringify(createView(article).snapshot().blocks)]
                      .some(text=>text.includes('OverlayProbe7342'))]
                }""")
                self.assertEqual(observed, ['OverlayProbe7342', True, False])
                expect(self.output).to_have_text('OverlayProbe7342')
                expect(self.panel.locator('.echo-receipt')).to_contain_text('19px')
                expect(self.panel.locator('.echo-edit-state')).to_have_attribute('data-state', 'applied')
                self.assertEqual(len(self.requests), 2)
                self.ask(action('open_search', query='Harness'), dict(content='done'))
                prior = json.loads(self.requests[0]['messages'][1]['content'])
                self.assertEqual(prior['view']['undoDepth'], 1)
                self.assertEqual(json.dumps(prior['history']).count('OverlayProbe7342'), 1)
                expect(self.panel).to_have_js_property('inert', True)
                expect(self.page.locator('#search-input')).to_be_focused()
                self.page.keyboard.press('Escape')
                expect(self.panel).to_have_js_property('inert', False)
                expect(self.panel.locator('input')).to_be_focused()
                self.panel.locator('.echo-restore button').first.click()
                expect(self.article).not_to_have_css('font-size', '19px')
                expect(self.output).to_have_text('Undo')
                expect(self.panel.locator('.echo-receipt')).to_be_empty()

    def test_presentation(self):
        for width in (1440, 390):
            with self.subTest(width=width):
                self.page.set_viewport_size(dict(width=width, height=850))
                self.visit()
                self.panel.evaluate("""root => {
                  const label = root.querySelector('.echo-edit-state')
                  const observer = new MutationObserver(() => {
                    if (label.dataset.state !== 'applied') return
                    observer.disconnect()
                    label.removeAttribute('data-state')
                    for (const el of [label,root.querySelector('output'),root.querySelector('.echo-receipt')])
                      el.replaceWith(el.cloneNode(false))
                  })
                  observer.observe(label,{attributes:true,attributeFilter:['data-state']})
                }""")
                self.ask(change(0, 19), change(0, 23))
                expect(self.panel.locator('.echo-edit-state')).to_have_attribute('data-state', 'partial')
                expect(self.output).to_contain_text('仍然生效')
                expect(self.panel.locator('.echo-receipt')).to_contain_text('19px')
                expect(self.article).to_have_css('font-size', '19px')
                self.ask(dict(content='next'))
                observation = json.loads(self.requests[0]['messages'][1]['content'])
                self.assertFalse(observation['history'])
                self.assertEqual(observation['view']['undoDepth'], 1)
                expect(self.output).to_have_text('next')


if __name__ == '__main__':
    unittest.main()
