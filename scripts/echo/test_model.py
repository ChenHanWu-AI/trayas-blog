"""Provider requests against a disposable loopback service. No external network."""
import io
import json
import os
import unittest
from contextlib import redirect_stderr
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
from unittest.mock import patch

import model
import server

MESSAGES = [{'role': 'system', 'content': 'rules'}, {'role': 'user', 'content': 'private question'}]
TOOLS = [{'type': 'function', 'function': {'name': 'list_series', 'description': '', 'parameters': {}}}]
CALL = {'id': 'a', 'type': 'function', 'function': {'name': 'list_series', 'arguments': '{}'}}
KEY = 'fixture-secret'


class Service(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = self.rfile.read(int(self.headers['Content-Length']))
        self.server.seen.append((self.path, self.headers['Authorization'], json.loads(body)))
        status, headers, answer = self.server.reply
        self.send_response(status)
        for name, value in headers.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(answer if isinstance(answer, bytes) else json.dumps(answer).encode())


def answer(finish='stop', **message):
    return 200, {}, {'choices': [{'finish_reason': finish, 'message': message}]}


class ModelTest(unittest.TestCase):
    def setUp(self):
        self.service = HTTPServer(('127.0.0.1', 0), Service)
        self.service.seen, self.service.reply = [], answer(content='ok')
        Thread(target=self.service.serve_forever, daemon=True).start()
        self.addCleanup(self.service.server_close)
        self.addCleanup(self.service.shutdown)
        self.base = f'http://127.0.0.1:{self.service.server_port}/v1'
        self.config = model.configure('compatible', self.base + '/', 'local/model:7b')

    def ask(self, tools=TOOLS):
        log = io.StringIO()
        with redirect_stderr(log):
            result = model.ask(self.config, KEY, MESSAGES, tools)
        for private in (KEY, 'private question', 'secret detail'):
            self.assertNotIn(private, log.getvalue())
        return result

    def test_deepseek_request_is_unchanged(self):
        """Exact bytes of the request before providers existed."""
        old = dict(model='deepseek-flash', temperature=0, thinking={'type': 'disabled'}, max_tokens=1024,
                   messages=MESSAGES)
        self.assertEqual(model.payload(model.DEFAULT, MESSAGES, []), json.dumps(old).encode())
        self.assertEqual(model.payload(model.DEFAULT, MESSAGES, TOOLS), json.dumps({**old, 'tools': TOOLS}).encode())
        with patch('model.http.client.HTTPSConnection') as https, redirect_stderr(io.StringIO()):
            https.return_value.getresponse.return_value.status = 503
            result = model.ask(model.DEFAULT, KEY, MESSAGES, [])
        self.assertEqual(result, {'error': 'DeepSeek HTTP 503'})
        self.assertEqual(https.call_args.args[0], 'api.deepseek.com')
        self.assertEqual(https.return_value.request.call_args.args[:2], ('POST', '/chat/completions'))

    def test_other_providers_receive_only_their_fields(self):
        openai = model.configure('openai', 'https://api.openai.com/v1', 'gpt-test')
        body = json.loads(model.payload(openai, MESSAGES, TOOLS))
        self.assertEqual(body.keys(), {'model', 'max_completion_tokens', 'messages', 'tools', 'parallel_tool_calls'})
        self.assertNotIn('parallel_tool_calls', json.loads(model.payload(openai, MESSAGES, [])))
        self.ask()
        path, auth, body = self.service.seen[0]
        self.assertEqual((path, auth), ('/v1/chat/completions', 'Bearer ' + KEY))
        self.assertEqual(body, {'model': 'local/model:7b', 'temperature': 0, 'max_tokens': 1024,
                                'messages': MESSAGES, 'tools': TOOLS})

    def test_replies_share_one_shape(self):
        for message, expected in (
                ({'content': 'ok'}, {'content': 'ok', 'tool_calls': []}),
                ({'content': 'ok', 'tool_calls': None}, {'content': 'ok', 'tool_calls': []}),
                ({'content': None, 'tool_calls': [CALL]}, {'content': None, 'tool_calls': [CALL]})):
            self.service.reply = answer(**message)
            self.assertEqual(self.ask(), expected)
        self.service.reply = answer('length', content='half')
        self.assertEqual(self.ask(), {'error': 'Response truncated'})

    def test_failures_reveal_nothing(self):
        failed = {'error': 'Local Echo request failed'}
        for reply, expected in (
                ((401, {}, b'secret detail'), {'error': 'Compatible API HTTP 401'}),
                ((200, {}, b'secret detail'), failed), ((200, {}, {'choices': []}), failed),
                ((200, {}, {'error': 'secret detail'}), failed)):
            self.service.reply = reply
            self.assertEqual(self.ask(), expected)

    def test_redirect_never_forwards_the_key(self):
        self.service.reply = 307, {'Location': self.base + '/elsewhere'}, b''
        self.assertEqual(self.ask(), {'error': 'Compatible API HTTP 307'})
        self.assertEqual(len(self.service.seen), 1)

    def test_addresses(self):
        for base in ('https://example.com', 'https://example.com:8443/openai/v1', 'http://localhost:11434/v1',
                     'http://127.0.0.1:1234', 'http://[::1]:8080/v1'):
            self.assertEqual(model.configure('compatible', base, 'm').base, base)
        for base in (None, '', 'example.com', 'ftp://example.com', 'http://example.com', 'http://192.168.1.2/v1',
                     'http://localhost.example.com', 'http://127.0.0.1.example.com', 'https://user:pw@example.com',
                     'https://example.com?key=1', 'https://example.com#x', 'https://example.com/a/../b',
                     'https://example.com:99999', 'https://example.com:0', 'https://', 'https://exa mple.com',
                     'https://example.com\r\nX: y', 'https://example.com\n', 'https://[::1', 'https://a.com/' + 'a' * 300):
            with self.subTest(base=base), self.assertRaises(model.ConfigError):
                model.configure('compatible', base, 'm')
        for provider in ('deepseek', 'openai'):
            with self.assertRaises(model.ConfigError):
                model.configure(provider, 'https://example.com', 'm')

    def test_names_and_keys(self):
        for provider, name in (('other', 'm'), (None, 'm'), (['deepseek'], 'm'), ('compatible', ''),
                               ('compatible', 'a b'), ('compatible', None), ('compatible', 'm\n'), ('compatible', 'm' * 129)):
            with self.subTest(provider=provider, name=name), self.assertRaises(model.ConfigError):
                model.configure(provider, 'https://example.com', name)
        self.assertTrue(model.valid_key(model.DEFAULT, 'sk-' + 'a' * 20))
        self.assertTrue(model.valid_key(self.config, 'ollama'))
        for config, key in ((model.DEFAULT, 'ollama'), (model.DEFAULT, 'sk-' + 'a' * 20 + '\n'), (self.config, ''),
                            (self.config, 'a b'), (self.config, 'a\r\nX: y'), (self.config, None), (self.config, 'a' * 257)):
            self.assertFalse(model.valid_key(config, key))


    def test_key_always_names_its_address(self):
        """Settings over HTTP. An older dashboard sent a key without saying which service it was for."""
        sidecar = server.ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        self.addCleanup(sidecar.server_close)
        host = f'127.0.0.1:{sidecar.server_port}'
        sidecar.voice, sidecar.config, sidecar.key = None, model.DEFAULT, ''

        def post(path, data):
            conn = HTTPConnection(host, timeout=5)
            try:
                conn.request('POST', path, json.dumps(data), {
                    'Origin': server.ORIGIN, 'Content-Type': 'application/json', 'Authorization': 'Bearer bridge'})
                response = conn.getresponse()
                self.assertEqual(response.status, 200)
                return json.loads(response.read())
            finally:
                conn.close()

        old = {'action': 'set', 'key': 'sk-' + 'a' * 20}
        with patch.object(server, 'HOST', host), patch.dict(os.environ, TRAYAS_BRIDGE='bridge'), \
                redirect_stderr(io.StringIO()):
            Thread(target=sidecar.serve_forever, daemon=True).start()
            self.addCleanup(sidecar.shutdown)
            self.assertEqual(post('/settings', old), {'error': 'invalid'})
            self.assertEqual(sidecar.key, '')
            saved = post('/settings', {'action': 'configure', 'provider': 'compatible', 'baseUrl': self.base,
                                       'model': 'local', 'key': KEY})
            self.assertEqual(saved, {'voice': False, 'model': True, 'provider': 'compatible'})
            self.assertEqual(post('/settings', old), {'error': 'invalid'})
            self.assertEqual((sidecar.config.base, sidecar.key), (self.base, KEY))
            mode = {'kind': 'start', 'voice': False, 'contextual': False, 'edit': False, 'recheck': False}
            post('/turn', {'mode': mode, 'messages': MESSAGES[1:], 'tools': []})
        self.assertEqual([auth for _, auth, _ in self.service.seen], ['Bearer ' + KEY])


if __name__ == '__main__':
    unittest.main()
