"""Loopback-only browser fault injection. Both model and status are fixtures."""
import os
import json
from playwright.sync_api import expect, sync_playwright
from test_browser import BASE, API, POST, action


def exercise(browser):
    page = browser.new_page()
    queue, logs, requests = [], [], []
    page.on("console",lambda msg: logs.append(msg.text) if msg.text.startswith("Echo ") else None)
    panel = page.locator("#echo-local")
    output = panel.locator("output")
    state = panel.locator(".echo-edit-state")
    toggle = panel.locator(".echo-toggle")
    field = panel.locator("input")
    headers = {"Access-Control-Allow-Origin":BASE,"Access-Control-Allow-Headers":"content-type",
               "Access-Control-Allow-Methods":"POST"}

    def route(r):
        if r.request.method == 'OPTIONS':
            return r.fulfill(status=204,headers=headers)
        if r.request.url == API + '/status':
            return r.fulfill(json={"model":True,"voice":False},headers=headers)
        assert r.request.url == API + '/turn' and queue
        requests.append(r.request.post_data_json)
        item = queue.pop(0)
        if item == 'disconnect':
            return r.abort()
        if item == 'stop':
            toggle.click()
            return r.abort()
        return r.fulfill(json=item,headers=headers)

    page.route(API+'/**',route)

    def visit():
        assert page.goto(BASE+POST).ok
        expect(panel.locator('.echo-mode')).not_to_be_empty()
        toggle.click()

    def ask(*items):
        assert not queue
        requests.clear()
        queue.extend(items)
        field.fill('private fixture')
        field.press('Enter')
        expect(output).not_to_have_text('处理中…')
        assert not queue

    visit()
    ask("disconnect")
    assert any("model failed" in l for l in logs)
    assert not any("private fixture" in l for l in logs)
    expect(state).to_have_attribute('data-state','ready')
    dark = action('edit_view',revision=0,changes=[dict(target='page',style=dict(backgroundColor='#14212a'))])
    ask(dark, 'disconnect')
    expect(state).to_have_attribute('data-state','applied')
    expect(output).to_contain_text('回复中断')
    assert page.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(20, 33, 42)'
    assert requests[0]['trace'].split('/')[0] == requests[1]['trace'].split('/')[0]
    assert requests[1]['trace'].endswith('/2')
    assert any('edit_view returned' in l for l in logs)
    ask(action('edit_view',revision=1,undo='all'), 'disconnect')
    expect(state).to_have_attribute('data-state','restored')
    expect(output).to_contain_text('已执行撤销')
    assert page.evaluate("getComputedStyle(document.body).backgroundColor")!='rgb(20, 33, 42)'
    ask(action('open_search',query='Harness'), 'disconnect')
    expect(output).to_contain_text('已搜索')
    visit()
    # Arrival is only known on the next document.
    queue.extend([action('switch_language',language='en',expectedPage=POST),'disconnect'])
    field.fill('switch language')
    field.press('Enter')
    page.wait_for_url(BASE+'/en'+POST)
    expect(output).to_contain_text('Reached /en'+POST)
    expect(output).to_contain_text('Remaining steps unconfirmed')
    assert not queue
    visit()
    ask(action('switch_language',language='en',expectedPage='/about/'))
    expect(output).to_contain_text('已停止')
    assert page.url==BASE+POST
    print('PASS verified undo, search, language landing and mismatched prerequisite')
    visit()
    requests.clear()
    summary=' '.join('Observation '+str(i) for i in range(220))
    queue.extend([action('navigate_page',page='about'),dict(content=summary)])
    field.fill('Open the about page and summarize it')
    field.press('Enter')
    page.wait_for_url(BASE+'/about/')
    expect(output).to_have_text(summary)
    assert 'edit_view' not in [t['function']['name'] for t in requests[-1]['tools']]
    assert len(requests)==2 and not page.locator('[data-echo-patch]').count()
    print('PASS read-only continuation and full fixture delivery')
    visit()
    ask(dark, 'stop')
    expect(field).to_be_hidden()
    page.wait_for_timeout(100)
    assert any('stopped' in l for l in logs),logs
    assert page.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(20, 33, 42)'
    print('PASS initial failure, disconnect after edit, trace pairing and deliberate stop')
    visit()
    done = {'content':'ok'}
    def change(rev,size):
        return action('edit_view',revision=rev,changes=[dict(target='article',style=dict(fontSize=size))])
    ask(change(0,19),done)
    older=json.loads(requests[-1]['messages'][-1]['content'])['result']['changeId']
    ask(change(1,23),done)
    current=json.loads(requests[-1]['messages'][-1]['content'])['result']['changeId']
    assert older!=current
    ask('disconnect')  # no third change was committed
    html=page.locator('article.post').evaluate('el=>el.outerHTML')
    for extra in ({}, {'changeId':current+1}, {'changeId':older}):
        ask(action('edit_view',revision=2,undo='last',**extra))
        expect(state).to_have_attribute('data-state','rejected')
        assert page.locator('article.post').evaluate('el=>el.outerHTML')==html
    ask(action('edit_view',revision=2,undo='turn',changeId=current),done)
    assert json.loads(requests[-1]['messages'][-1]['content'])['result']['undone']==current
    expect(page.locator('article.post')).to_have_css('font-size','19px')
    ask(action('edit_view',revision=3,undo='last',changeId=current))
    expect(state).to_have_attribute('data-state','rejected')
    expect(page.locator('article.post')).to_have_css('font-size','19px')
    print('PASS change identity, unknown change, stale same-target undo and replay')
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.environ.get("BROWSER_CHANNEL","chrome"))
        exercise(browser)
        browser.close()
