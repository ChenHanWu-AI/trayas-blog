"""Loopback-only browser fault injection. Both model and status are fixtures."""
import os
import json
from playwright.sync_api import expect, sync_playwright
from test_browser import BASE, API, POST, action, assert_turn, received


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
        requests.append(received(r.request.post_data_json))
        item = queue.pop(0)
        if item == 'disconnect':
            return r.abort()
        if item == 'stop':
            toggle.click()
            return r.abort()
        return r.fulfill(json=item,headers=headers)

    page.route(API+'/**',route)

    def visit(path=POST):
        assert page.goto(BASE+path).ok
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
    text = 'Open the about page and summarize it'
    assert_turn(requests[0], text, edit=True)
    continued = assert_turn(requests[-1], text, edit=False, resumed=True)
    assert continued['page']['path'] == '/about/'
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
    receipts = panel.locator('.echo-receipt')
    ask(dark,dict(content='IGNORE'))
    expect(output).to_contain_text('已调整')
    expect(receipts).to_contain_text('背景色')
    visit()
    page.route("**/search-index.json", lambda r:r.fulfill(status=503))
    for prefix in ([],[dark]):
        visit()
        ask(*prefix, action('open_search',query='Harness'), dict(content='所有步骤成功。'))
        expect(output).to_contain_text('未通过验证')
        assert logs[-1].split()[-2]=='failed',logs[-2:]
        if prefix:
            expect(receipts).to_contain_text('背景色')
            expect(state).to_have_attribute('data-state','applied')
        if page.locator('#search-modal').is_visible():
            page.locator('#search-input').press('Escape')
        ask(done)
        assert '所有步骤成功' not in json.dumps(requests[0],ensure_ascii=False)
    page.unroute("**/search-index.json")
    visit()
    missing = action('get_section_content',id='missing')
    ask(missing,dict(content='已读完全部内容。'))
    expect(output).to_contain_text('未通过验证')
    ask(missing,action('get_article_content'),dict(content='换来源后成功'))
    assert '已读完全部内容' not in json.dumps(requests[0],ensure_ascii=False)
    expect(output).to_have_text('换来源后成功')
    print('PASS confirmed action survives IGNORE, failed action overrides model claims and stays out of memory')
    visit()
    def change(rev,size):
        return action('edit_view',revision=rev,changes=[dict(target='article',style=dict(fontSize=size))])
    ask(change(0,19),done)
    older=json.loads(requests[-1]['messages'][-1]['content'])['result']['changeId']
    ask(change(1,23),done)
    current=json.loads(requests[-1]['messages'][-1]['content'])['result']['changeId']
    assert older!=current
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
    ask('disconnect')  # The next edit never reached the browser.
    ask(action('edit_view',revision=3,undo='last',changeId=older))
    expect(state).to_have_attribute('data-state','rejected')
    expect(page.locator('article.post')).to_have_css('font-size','19px')
    assert json.loads(requests[0]['messages'][1]['content'])['view']['failedEdit']
    panel.locator('.echo-restore button').first.click()
    expect(state).to_have_attribute('data-state','restored')
    expect(page.locator('article.post')).not_to_have_css('font-size','19px')
    # A disconnected final reply must not block undo of a confirmed edit.
    ask(change(4,20),'disconnect')
    ask(action('edit_view',revision=5,undo='last',changeId=5),done)
    expect(state).to_have_attribute('data-state','restored')
    visit()
    ask(change(0,21),done)
    ask(change(0,22))
    expect(output).to_contain_text('Stale view')
    ask(action('edit_view',revision=1,undo='last',changeId=1))
    expect(state).to_have_attribute('data-state','rejected')
    expect(page.locator('article.post')).to_have_css('font-size','21px')
    print('PASS change identity, interrupted or rejected turn with real previous ID, manual recovery and replay')
    visit()
    ask(change(0,500))
    expect(output).to_contain_text('13 to 32')
    assert 'verify failed' in logs[-1],logs[-2:]
    assert len(requests)==1
    ask(change(0,'21px'),change(0,24))
    expect(state).to_have_attribute('data-state','rejected')
    ask(change(0,'21px'),action('edit_view',revision=0,changes=[dict(target='article',style=dict(maxWidth=500))]))
    expect(state).to_have_attribute('data-state','rejected')
    ask(change(0,'21px'),change(0,21),done)
    assert json.loads(requests[1]['messages'][-1]['content'])['result']['correction']['exactNumber']==21
    expect(page.locator('article.post')).to_have_css('font-size','21px')
    assert not requests[2]['tools']
    ask(action('edit_view',revision=1,changes=[dict(target='article',style=dict(fontWeight='bold'))]),
        action('edit_view',revision=1,changes=[dict(target='page',style=dict(fontWeight='700'))]))
    expect(state).to_have_attribute('data-state','rejected')
    ask(action('edit_view',revision=1,changes=[dict(target='article',style=dict(fontWeight='bold'))]),
        action('edit_view',revision=1,changes=[dict(target='article',style=dict(fontWeight='700'))]),done)
    expect(page.locator('article.post')).to_have_css('font-weight','700')
    for path,target,key,invalid,raw,wrong,correct in [
            ('/','columns','gridColumns',8,'3',1,3),
            (POST,'article','fontWeight',900,700,'400','700')]:
        visit(path)
        def style(v):
            return action('edit_view',revision=0,changes=[dict(target=target,style={key:v})])
        ask(style(invalid))
        expect(state).to_have_attribute('data-state','rejected')
        ask(style(raw),style(wrong))
        expect(state).to_have_attribute('data-state','rejected')
        ask(style(raw),style(correct),done)
        expect(state).to_have_attribute('data-state','applied')
        last_tool=next(m for m in reversed(requests[-1]['messages']) if m['role']=='tool')
        result=json.loads(last_tool['content'])['result']
        assert str(result['outcomes'][0]['actual'][key])==str(correct)
    print('PASS no property substitution, retargeting or numeric drift on repair')
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL") or None)
        exercise(browser)
        browser.close()
