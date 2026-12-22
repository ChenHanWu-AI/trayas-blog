"""Optional browser regression suite. Build dist first, then run with Python Playwright."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import sync_playwright, expect


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


CASES = [
    'A&B', 'amp', '<code>', '"quote"', "O'Neil", 'C++', 'a.b', 'a*b', 'x?', '[abc]',
    '(group)', '^begin', 'end$', 'a|b', 'a\\b', 'hello world', '中文', '跨语言',
    '📚', 'café', 'a{2}', 'MiXeD', 'long-list',
]
PROFILES = [
    ('/', 1440, 'light'), ('/en/', 1280, 'dark'), ('/', 390, 'dark'),
    ('/en/', 390, 'light'), ('/', 768, 'light'),
]


def check(browser, origin, path, width, theme):
    page = browser.new_page(viewport={'width': width, 'height': 760}, color_scheme=theme)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    # Use synthetic titles so the suite also works after replacing all example posts.
    rows = [dict(title='A&B <tag> ' + q, url=path, tags=[], description='', column='Test')
            for q in CASES + ['long-list'] * 24]
    page.route('**/search-index.json', lambda route: route.fulfill(json=rows))
    page.goto(origin + path)
    field = page.locator('#search-input')
    results = page.locator('#search-results a')
    for query in CASES:
        page.keyboard.press('Control+k')
        expect(field).to_be_focused()
        field.fill(query.lower())
        expect(results.first).to_be_visible()
        assert results.first.inner_text().startswith('A&B <tag> ' + query), query
        assert results.first.locator('mark').first.inner_text().lower() == query.lower()
        assert not results.locator('tag,code').count()
        field.dispatch_event('keydown', {'key': 'Escape', 'isComposing': True})
        expect(field).to_be_focused()
        if query == 'long-list':
            expect(results).to_have_count(20)
            expect(page.locator('#search-summary')).to_contain_text('25')
            for _ in range(19):
                field.press('ArrowDown')
            expect(results.last).to_have_class('r-main sel')
            expect(results.last).to_be_in_viewport()
        field.press('Escape')
        expect(field).to_be_hidden()
    # Missing accelerator must still honor every term and preserve original text.
    page.route('**/search-bm25.json', lambda route: route.abort())
    page.route('**/search-index.json', lambda route: route.fulfill(json=[
        dict(title='ＡＩ ﬂow 权限管理', url=path, tags=[], description='', column='Test'),
        dict(title='ＡＩ 📚', url=path, tags=[], description='', column='Test'),
    ]))
    page.reload()
    page.keyboard.press('Control+k')
    field.fill('权限管理 AI flow')
    expect(results).to_have_count(1)
    expect(results.first.locator('.r-title mark')).to_have_text(['ＡＩ', 'ﬂow', '权限', '管理'])
    field.fill('AI 📚')
    expect(results).to_have_count(1)
    expect(results.first).to_contain_text('📚')
    page.route('**/search-index.json', lambda route: route.fulfill(json=[
        dict(title='Example', url=path, tags=[], description='', column='Test', body='permission policy',
             chunks=[dict(text='permission policy', path='Section ' + a, anchor=a) for a in ['one','one','two','three','four']])
    ]))
    page.reload()
    page.keyboard.press('Control+k')
    field.fill('How do I manage permission policy across teams')
    expect(results).to_have_count(3)
    expect(page.locator('#search-results .r-weak')).to_have_count(1)
    assert [a.get_attribute('href') for a in results.all()] == [path+'#'+a for a in ['one','two','three']]
    field.press('Shift+Tab')
    expect(results.last).to_be_focused()
    results.last.press('Tab')
    expect(field).to_be_focused()
    field.fill('How do I manage permission policy')
    expect(page.locator('#search-results .r-weak')).to_have_count(0)
    field.press('ArrowDown')
    field.press('Enter')
    page.wait_for_url(origin+path+'#two')
    expect(field).to_be_hidden()
    assert not page.locator('main').first.evaluate('el=>el.inert')
    page.keyboard.press('Control+k')
    field.fill('permission policy')
    results.nth(1).click()
    expect(field).to_be_hidden()
    assert not errors, errors
    page.close()
    print(path, width, theme, len(CASES), 'passed', flush=True)


if __name__ == '__main__':
    handler = partial(QuietHandler, directory='dist')
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL') or None)
            for profile in PROFILES:
                check(browser, 'http://127.0.0.1:' + str(server.server_port), *profile)
            browser.close()
        finally:
            server.shutdown()
    print(len(CASES) * len(PROFILES), 'browser cases passed')
