"""Compare the system prompt and tool definitions Echo sends with a recorded baseline.

Refactoring must move these without changing them. Only SHA-256 digests are stored, never the text.
The model is replaced by a fixture, so no key is needed and nothing leaves this computer.

    python -B scripts/echo/request_fingerprint.py            compare with the baseline
    python -B scripts/echo/request_fingerprint.py --write    record an intended change
"""
import argparse
import hashlib
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import sync_playwright

from policy import assemble

ROOT = Path(__file__).resolve().parents[2]
BASELINE = ROOT / 'scripts/fixtures/echo-request.json'
# One page per tool set: directory, article and series chapter.
PAGES = ('/', '/harness/agent-runtime/', '/series/claude-code/00/')


def digest(value):
    text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(text.encode()).hexdigest()


def upstream(body):
    """Messages and tools as the model receives them, after the server adds its instructions."""
    messages, tools = assemble(body)
    return {'messages': messages, 'tools': tools}


def free_port():
    """The page expects the sidecar on the preceding port, so both must be unused."""
    for _ in range(50):
        with socket.socket() as probe, socket.socket() as sidecar:
            probe.bind(('127.0.0.1', 0))
            port = probe.getsockname()[1]
            try:
                sidecar.bind(('127.0.0.1', port - 1))
            except OSError:
                continue
            return port
    raise RuntimeError('No free port pair')


def capture(browser, base, api, path):
    page = browser.new_page(viewport={'width': 1440, 'height': 800})
    page.set_default_timeout(20000)
    requests, errors = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def fixture(route):
        request = route.request
        headers = {'Access-Control-Allow-Origin': base, 'Access-Control-Allow-Headers': 'content-type',
                   'Access-Control-Allow-Methods': 'POST'}
        if request.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        if request.url == api + '/status':
            return route.fulfill(json={'model': True, 'voice': False}, headers=headers)
        if request.url == api + '/turn':
            requests.append(request.post_data_json)
            return route.fulfill(json={'content': 'ok', 'tool_calls': []}, headers=headers)
        return route.abort()

    page.route(api + '/**', fixture)
    if not page.goto(base + path).ok:
        raise RuntimeError('Page unavailable: ' + path)
    page.wait_for_function("() => document.querySelector('.echo-mode')?.textContent")
    page.locator('.echo-toggle').click()
    field = page.locator('#echo-local input')
    field.fill('这页讲什么？')
    field.press('Enter')
    deadline = time.monotonic() + 20
    while not requests and time.monotonic() < deadline:
        page.wait_for_timeout(50)
    page.close()
    if errors or len(requests) != 1:
        raise RuntimeError(f'{path}: expected one request, saw {len(requests)}. {errors}')
    body = upstream(requests[0])
    system = [m['content'] for m in body['messages'] if m['role'] == 'system']
    if len(system) != 1:
        raise RuntimeError(path + ': expected one system message')
    return {'roles': [m['role'] for m in body['messages']], 'system': digest(system[0]),
            'tools': {t['function']['name']: digest(t) for t in body['tools']},
            'toolOrder': digest([t['function']['name'] for t in body['tools']])}


@contextmanager
def open_browser():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL') or None)
        try:
            yield browser
        finally:
            browser.close()


@contextmanager
def preview():
    """Yield the two origins of a disposable preview. No sidecar is started."""
    port = free_port()
    base, api = f'http://127.0.0.1:{port}', f'http://127.0.0.1:{port - 1}'
    with tempfile.TemporaryDirectory() as data, tempfile.TemporaryFile() as log:
        env = {**os.environ, 'PUBLIC_ECHO_PORT': str(port), 'TRAYAS_STATS': '0', 'TRAYAS_DATA_DIR': data,
               'TRAYAS_PYTHON': sys.executable, 'ASTRO_TELEMETRY_DISABLED': '1'}
        server = subprocess.Popen(['node', 'scripts/echo/dev.mjs'], cwd=ROOT, env=env, stdout=log, stderr=log)
        try:
            deadline = time.monotonic() + 40
            while True:
                try:
                    urllib.request.urlopen(base, timeout=5).close()
                    break
                except OSError:
                    if server.poll() is not None or time.monotonic() > deadline:
                        log.seek(0)
                        raise RuntimeError('Preview did not start\n' + log.read().decode('utf8', 'replace'))
                    time.sleep(0.2)
            yield base, api
        finally:
            server.terminate()
            server.wait()


def collect():
    with preview() as (base, api), open_browser() as browser:
        return {prefix + path: capture(browser, base, api, prefix + path)
                for prefix in ('', '/en') for path in PAGES}


def differences(old, new):
    for path in sorted(old.keys() | new.keys()):
        a, b = old.get(path, {}), new.get(path, {})
        for key in ('roles', 'system', 'toolOrder'):
            if a.get(key) != b.get(key):
                yield f'{path} {key}'
        left, right = a.get('tools', {}), b.get('tools', {})
        for name in sorted(left.keys() | right.keys()):
            if left.get(name) != right.get(name):
                yield f'{path} tool {name}'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--write', action='store_true', help='Replace the recorded baseline')
    args = parser.parse_args()
    current = collect()
    if args.write:
        BASELINE.write_text(json.dumps(current, indent=2) + '\n', encoding='utf8', newline='\n')
        print('Recorded', len(current), 'pages')
    else:
        changed = list(differences(json.loads(BASELINE.read_text(encoding='utf8')), current))
        if changed:
            sys.exit('Request changed:\n' + '\n'.join(changed))
        print('PASS', len(current), 'pages send the recorded prompt and tools')
