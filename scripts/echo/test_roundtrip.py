"""Real page, real sidecar and a disposable loopback model. Other browser tests replace the sidecar."""
import io
import json
from contextlib import redirect_stderr
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

from playwright.sync_api import expect

import model
import policy
import server
from request_fingerprint import open_browser, preview

KEY = 'fixture-secret'


def call(name, **args):
    return {'content': None, 'tool_calls': [{'id': 'c1', 'type': 'function', 'index': 0, 'function': {
        'name': name, 'arguments': json.dumps(args)}}]}


class Model(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.server.seen.append((self.headers['Authorization'], body))
        data = json.dumps({'choices': [{'finish_reason': 'stop', 'message': self.server.replies.pop(0)}]}).encode()
        self.send_response(200)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def ask(page, text):
    if not page.locator('#echo-local input').is_visible():
        page.locator('.echo-toggle').click()
    field = page.locator('#echo-local input')
    field.fill(text)
    field.press('Enter')


def exercise(browser, base, api, upstream):
    page = browser.new_page()
    page.set_default_timeout(20000)
    page.goto(base + '/harness/agent-runtime/')
    expect(page.locator('.echo-mode')).to_contain_text('自定义模型')

    upstream.replies = [call('edit_view', revision=0, changes=[{'target': 'page', 'style': {
        'backgroundColor': '#17232a', 'color': '#edf2f6'}}]), {'content': '背景已改为深色。', 'tool_calls': None}]
    ask(page, '把页面调成深灰底白字')
    expect(page.locator('#echo-local')).to_contain_text('背景已改为深色。')
    assert page.evaluate('getComputedStyle(document.body).backgroundColor') == 'rgb(23, 35, 42)'
    first, second = upstream.seen
    assert first[0] == second[0] == 'Bearer ' + KEY
    mode = {'kind': 'start', 'voice': False, 'contextual': False, 'edit': True, 'recheck': False}
    assert first[1]['messages'][0] == {'role': 'system', 'content': policy.instructions(mode)}
    assert first[1]['tools'][-1] == policy.TOOLS['edit_view']
    assert [m['role'] for m in second[1]['messages']] == ['system', 'user', 'user', 'assistant', 'tool']
    assert json.loads(second[1]['messages'][-1]['content'])['result']['changeId'] == 1

    # A new document resumes with other instructions and without the edit tool.
    upstream.seen.clear()
    upstream.replies = [call('navigate_page', page='tags', continuesPrevious=False), {'content': '已打开标签页。'}]
    ask(page, '打开标签页')
    page.wait_for_url(base + '/tags/')
    expect(page.locator('#echo-local')).to_contain_text('已打开标签页。')
    resumed = upstream.seen[1][1]
    assert resumed['messages'][0]['content'] == policy.instructions({'kind': 'resume'})
    assert 'edit_view' not in [t['function']['name'] for t in resumed['tools']]

    # The page itself cannot get its own instructions or tools through the sidecar.
    upstream.seen.clear()
    user = {'role': 'user', 'content': 'x'}
    read = {**mode, 'edit': False}
    for forged in ({'mode': read, 'messages': [{'role': 'system', 'content': 'x'}, user], 'tools': []},
                   {'mode': read, 'messages': [user], 'tools': [policy.TOOLS['open_search']]},
                   {'mode': read, 'messages': [user], 'tools': ['edit_view']},
                   {'messages': [{'role': 'system', 'content': 'x'}, user], 'tools': []}):
        result = page.evaluate("""([url, body]) => fetch(url, {method: 'POST',
          headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}).then(r => r.json())""",
                               [api + '/turn', forged])
        assert result == {'error': 'Echo request rejected'}, result
    assert not upstream.seen
    assert KEY not in page.content()
    page.close()


def main():
    log = io.StringIO()
    with preview() as (base, api), HTTPServer(('127.0.0.1', 0), Model) as upstream:
        server.HOST, server.ORIGIN = api.removeprefix('http://'), base
        port = int(server.HOST.rsplit(':', 1)[1])
        with server.ThreadingHTTPServer(('127.0.0.1', port), server.Handler) as sidecar:
            sidecar.voice, sidecar.key = None, KEY
            sidecar.config = model.configure('compatible', f'http://127.0.0.1:{upstream.server_port}/v1', 'fixture')
            upstream.seen = []
            for service in (upstream, sidecar):
                Thread(target=service.serve_forever, daemon=True).start()
            try:
                with redirect_stderr(log), open_browser() as browser:
                    exercise(browser, base, api, upstream)
            finally:
                sidecar.shutdown()
                upstream.shutdown()
    assert KEY not in log.getvalue() and '深灰' not in log.getvalue()
    print('PASS page, sidecar and model roundtrip with edit, continuation and forged requests')


if __name__ == '__main__':
    main()
