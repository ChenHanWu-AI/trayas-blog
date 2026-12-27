"""Run against node scripts/echo/dev.mjs. Fixtures replace the model, never the site tools."""
import json
import os
PORT = int(os.getenv("PUBLIC_ECHO_PORT", "48773"))
if not 1025 <= PORT <= 65535: raise ValueError("Invalid Echo port")
from playwright.sync_api import sync_playwright, expect
from policy import assemble

BASE = "http://127.0.0.1:" + str(PORT)
API = "http://127.0.0.1:" + str(PORT-1)
POST = "/harness/agent-runtime/"


def action(name, **args):
    return {"tool_calls": [{"id": "call-" + name, "type": "function",
                            "function": {"name": name, "arguments": json.dumps(args)}}]}


def received(body):
    """What the model gets. Rejects any browser request the server would refuse."""
    messages, tools = assemble(body)
    return {**body, "messages": messages, "tools": tools}


def assert_turn(request, text, *, edit, resumed=False, summary=False):
    """Check the wire contract on synthetic requests without storing the prompt or user data."""
    messages = request['messages']
    roles = ['system'] + ['user'] * (3 if summary else 2)
    if resumed:
        roles.extend(['assistant', 'tool'])
        call, = messages[-2]['tool_calls']
        assert call['id'] and messages[-1]['tool_call_id'] == call['id']
    assert [m['role'] for m in messages] == roles
    observation = json.loads(messages[2 if summary else 1]['content'])
    assert {'page', 'pages', 'columns', 'viewport', 'history', 'selection'} <= observation.keys()
    assert json.loads(messages[3 if summary else 2]['content']) == {'text': text}
    names = [t['function']['name'] for t in request['tools']]
    assert len(set(names)) == len(names) and {'open_search','switch_language'} <= set(names)
    assert ('edit_view' in names) == edit
    if resumed:
        assert not observation['history'] and not observation['selection'] and 'view' not in observation
    elif not edit:
        assert 'regions' not in observation['view']
    return observation


def exercise(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 800})
    page.set_default_timeout(10000)
    errors, requests, replies = [], [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    model = False

    def fixture(route):
        request = route.request
        headers = {"Access-Control-Allow-Origin": BASE,
                   "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST"}
        if request.method == "OPTIONS":
            return route.fulfill(status=204, headers=headers)
        if request.url == API + "/status":
            return route.fulfill(json={"model": model, "voice": False}, headers=headers)
        if request.url != API + "/turn" or not replies:
            errors.append("Unexpected sidecar request")
            return route.abort()
        requests.append(received(request.post_data_json))
        route.fulfill(headers=headers, json=replies.pop(0))

    page.route(API + "/**", fixture)
    output = page.locator("#echo-local output")
    toggle = page.locator(".echo-toggle")

    def visit(path):
        assert page.goto(BASE + path).ok
        page.wait_for_function("() => document.querySelector('.echo-mode')?.textContent")
        toggle.click()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    def ask(text, *responses):
        assert not replies
        requests.clear()
        replies.extend(responses)
        field = page.locator("#echo-local input")
        field.fill(text)
        field.press("Enter")

    if os.getenv("ECHO_DIAGNOSTIC") == "1":
        model = True
        diagnostic(page, visit, ask, output, requests, replies)
        assert not errors, errors
        page.close()
        return

    for prefix, target, message in (("/", "/en/tags/", "Local run complete"), ("/en/", "/tags/", "本地试跑完成")):
        visit(prefix)
        page.locator("#echo-local [data-demo]").last.click()
        page.wait_for_url(BASE + target)
        expect(output).to_contain_text(message)
        assert not page.evaluate("sessionStorage.getItem('trayas.echo.pending.v3')")
        visit(prefix)
        page.locator('[data-demo="search"]').click()
        page.wait_for_url(BASE + prefix + "harness/agent-runtime/**")
        expect(output).to_contain_text("本地试跑完成" if prefix == "/" else "Local run complete")
        assert page.locator("article.post h1").is_visible()

    model = True
    visit(POST)
    page.evaluate("""() => {
      const r = document.createRange();
      r.selectNodeContents(document.querySelector('article template[data-body-start] ~ p'));
      getSelection().removeAllRanges(); getSelection().addRange(r);
    }""")
    expect(page.locator(".echo-quote")).to_be_visible()
    ask("这段什么意思", {"content": "mock explanation"})
    expect(output).to_have_text("mock explanation")
    user = json.loads(requests[0]["messages"][1]["content"])
    assert user['page']['pairedPages']['paths']['tags']=='/en/tags/'
    assert any(c["count"] and c["no"] and c["description"] for c in user["columns"])
    assert "博客首页" in user["selection"] and user["page"]["path"] == POST
    assert user["page"]["seriesId"] == "claude-code" and user["page"]["chapter"] == 0
    assert user["page"]["outline"] and "text" not in user
    assert set(json.loads(requests[0]["messages"][2]["content"])) == {"text"}
    assert "Harness Engineering" in user["page"]["title"] and user["page"]["summary"]
    assert "博客首页" in user["quote"]["paragraph"] and user["page"]["column"]
    assert len(requests[0]["tools"]) == 15 and page.url == BASE + POST
    ask("再讲讲", {"content": "follow-up"})
    expect(output).to_have_text("follow-up")
    assert len(requests) == 1
    follow = assert_turn(requests[0], '再讲讲', edit=True)
    assert follow['history'][0]['answer'] == 'mock explanation'
    assert follow['selection'] == user['selection'] and follow['quote'] == user['quote']
    page.evaluate("""() => {
        const r = document.createRange(); r.selectNodeContents(document.querySelector('header.site'));
        getSelection().removeAllRanges(); getSelection().addRange(r);
    }""")
    expect(page.locator(".echo-quote")).to_be_hidden()
    ask("再切英文", action("switch_language", language="en", expectedPage="tags"))
    expect(output).to_contain_text("已停止")
    assert page.url == BASE + POST
    assert not json.loads(requests[0]["messages"][1]["content"])["selection"]
    ask("打开不存在的页", action("navigate_page", page="/missing/"), {"content": "unavailable"})
    expect(output).to_contain_text("未通过验证")
    expect(output).to_contain_text("Unknown public destination")
    assert "error" in json.loads(requests[-1]["messages"][-1]["content"])["result"]
    assert page.url == BASE + POST
    ask("读目录", *[action("get_current_article") for _ in range(3)], {"content": "bounded"})
    expect(output).to_have_text("bounded")
    assert len(requests) == 4 and requests[-1]["tools"] == []
    assert "error" in json.loads(requests[2]["messages"][-1]["content"])["result"]
    ask("核对几处资料再回答", *[action("get_reading_context",offset=n) for n in range(5)], {"content":"all checked"})
    expect(output).to_have_text("all checked")
    assert len(requests)==6 and all(r['tools'] for r in requests)
    assert all("IGNORE" not in r['messages'][0]['content'] for r in requests)
    visit(POST)
    ask("进入算力栏目", action("navigate_page",page="/compute/"), {"content":"column reached"})
    expect(output).to_have_text("column reached")
    entry = json.loads(requests[-1]["messages"][1]["content"])
    assert entry["page"]["listedArticles"] and "priorRequest" not in entry
    ask("进入关于并概括",action("navigate_page",page="about"),{"content":"about reached"})
    expect(output).to_have_text("about reached")
    assert json.loads(requests[-1]['messages'][-1]['content'])['current']['introduction']
    visit(POST)
    ask("打开哪个目录再切英文", {"content":"哪个目录？"})
    expect(output).to_have_text("哪个目录？")
    ask("标签页", action("navigate_page", page="/tags/", continuesPrevious=True),
        action("switch_language", language="en", expectedPage="tags"), {"content": "done"})
    page.wait_for_url(BASE + "/en/tags/")
    expect(output).to_have_text("done")
    assert [len(r["tools"]) for r in requests] == [15, 7, 7]
    for req in requests[1:]:
        carried = json.loads(req["messages"][1]["content"])
        assert carried["priorRequest"] == "打开哪个目录再切英文"
        assert not carried["history"] and not carried["selection"]
    assert all(t['function']['name']!='edit_view' for r in requests[1:] for t in r['tools'])
    assert [json.loads(r["messages"][-1]["content"])["current"]["path"] for r in requests[1:]] == ["/tags/", "/en/tags/"]
    visit("/series/claude-code/00/")
    page.evaluate("""() => {
      const r = document.createRange(), p = document.querySelector('article h2 + p');
      r.setStart(p.firstChild, 0); r.setEnd(p.firstChild, 3);
      getSelection().removeAllRanges(); getSelection().addRange(r);
    }""")
    expect(page.locator(".echo-quote")).to_be_visible()
    ask("哪一节", {"content": "section check"})
    expect(output).to_have_text("section check")
    selected = json.loads(requests[0]["messages"][1]["content"])
    assert selected["quote"]["sectionTitle"] == "先复现错误"
    assert len(selected["selection"]) == 3 < len(selected["quote"]["paragraph"])
    assert selected["page"]["articleId"] == "harness/agent-runtime"
    target = page.locator("article h2").first.get_attribute("id")
    ask("跳到第一节并切换英文", action("jump_to_section", id=target),
        action("switch_language", language="en", expectedPage="/series/claude-code/00/"),
        {"content": "reader OK"})
    page.wait_for_url(BASE + "/en/series/claude-code/00/#*")
    expect(output).to_have_text("reader OK")
    assert json.loads(requests[-1]["messages"][-1]["content"])["current"]["section"] == page.locator("article h2").first.get_attribute("id")
    visit(POST)
    ask("先定位再打开栏目", action("jump_to_section", id="missing"),
        action("get_current_article"), action("navigate_page", page="tags"))
    expect(output).to_contain_text("已停止后续操作")
    assert page.url == BASE + POST and len(requests) == 3
    visit(POST)
    ask("读不到也回到主页", action("get_section_content", id="missing"),
        action("navigate_page", page="home"), {"content": "home OK"})
    expect(output).to_have_text("home OK")
    assert page.url == BASE + "/"
    visit(POST)
    ask("搜一个词进入第一篇", action("open_search", query="zxqwv9834621"),
        action("open_article", url="/compute/latency/"))
    expect(output).to_contain_text("已停止后续操作")
    assert page.url == BASE + POST and len(requests) == 2
    visit(POST)
    ask("搜索后定位再开首篇", action("open_search",query="zxqwv9834621"),
        action("jump_to_section",id=page.locator("article h2").first.get_attribute("id")),
        action("open_article",url="/compute/latency/"))
    expect(output).to_contain_text("已停止后续操作")
    assert page.url.startswith(BASE+POST) and len(requests)==3
    assert json.loads(requests[-1]['messages'][-1]['content'])['result'].get('error') is None
    for noop in (action("switch_language",language="zh",expectedPage="/"),action("navigate_page",page="home")):
        visit("/")
        ask("在本页搜索后保持当前页面，再打开搜索结果",action("open_search",query="zxqwv9834621"),
            noop,action("open_article",url=POST))
        expect(output).to_contain_text("已停止后续操作")
        assert page.url==BASE+"/" and len(requests)==3
        assert json.loads(requests[-1]['messages'][-1]['content'])['result']['path']=='/'
    visit(POST)
    ask("没有搜索结果就从文章目录打开算力文章", action("open_search",query="zxqwv9834621"),
        action("navigate_page",page="posts"),action("open_article",url="/compute/latency/"),
        {"content":"catalog OK"})
    expect(output).to_have_text("catalog OK")
    assert page.url==BASE+"/compute/latency/"
    expect(page.locator('.echo-receipt')).to_contain_text('/compute/latency/')
    visit(POST)
    page.route("**/search-index.json", lambda r:r.fulfill(status=503),times=1)
    ask("搜索失败也要回首页",action("open_search",query="Harness"),action("navigate_page",page="home"))
    expect(output.locator("a")).to_have_attribute("href","/")
    assert page.url==BASE+POST
    output.locator("a").click()
    page.wait_for_url(BASE+"/")
    visit(POST)
    ask("进入关于页并总结",action("navigate_page",page="about"),{"content":"任务已完成"},{"content":"已到关于页，介绍站点内容。"})
    expect(output).to_have_text("已到关于页，介绍站点内容。")
    assert page.url==BASE+"/about/" and len(requests)==3 and not requests[-1]["tools"]
    visit(POST)
    ask("概括文章", {"content": "任务已完成"}, {"content": "repaired"})
    expect(output).to_have_text("repaired")
    assert len(requests) == 2 and requests[-1]["tools"] == []
    ask("简答", {"content": "EN"})
    expect(output).to_have_text("EN")
    assert len(requests) == 1
    visit('/en/series/')
    ask("列出目录", {"content":"inspected"})
    expect(output).to_have_text("inspected")
    data=json.loads(requests[0]["messages"][1]["content"])["page"]
    assert data['pairedPages']['paths']['tags']=='/tags/'
    assert 'listedArticles' not in data and data['directory']['kind']=='series'
    series=data['directory']['items'][0]
    assert 0 < series['publishedChapterCount'] <= series['plannedChapterCount']
    # Manual page change and an expired continuation must not issue any model request.
    key = "trayas.echo.pending.v3"
    for path, expected, lifetime in (("/about/", "/tags/", 15000), ("/tags/", "/tags/", -1000)):
        requests.clear()
        page.evaluate("""([key, href, lifetime]) => sessionStorage.setItem(key, JSON.stringify({
            href, language:'zh', expires:Date.now()+lifetime, run:{step:1,messages:[],seen:[]},
            call:{id:'stale'}
        }))""", [key, BASE + expected, lifetime])
        page.goto(BASE + path)
        expect(output).to_contain_text("已停止")
        assert not requests and not page.evaluate("key => sessionStorage.getItem(key)", key)
        assert page.url == BASE + path
    assert not errors and not replies, (errors, replies)
    page.close()
    print(width, "Echo local browser checks passed", flush=True)


def diagnostic(page, visit, ask, output, requests, replies):
    """Paired fault injection, including known failures. Report outcomes separately from CI."""
    cases = [
      ('bad-path','去不存在的栏目再切英文',[action('navigate_page',page='/missing/'),action('switch_language',language='en',expectedPage=POST)],POST),
      ('failed-scroll','定位失效的小节再进标签目录',[action('jump_to_section',id='missing'),action('navigate_page',page='tags')],POST),
      ('empty-search','查一下冷门词并进第一条',[action('open_search',query='zxqwv9834621'),action('open_article',url='/compute/latency/')],POST),
      ('repair-query','换个词重新搜索',[action('open_search',query='zxqwv9834621'),action('open_search',query='Harness'),action('open_article',url=POST)],POST),
      ('read-error','找不到这一节也帮我回首页',[action('get_section_content',id='missing'),action('navigate_page',page='home')],'/'),
      ('direct','请转到关于页面',[action('navigate_page',page='about')],'/about/'),
      ('short','切换语言在哪里',[],POST),
      ('placeholder','浓缩这一篇',[],POST),
      ('omitted','不要去首页，解释怎么进去',[action('navigate_page',page='home')],POST),
      ('fallback','新标签不行就在这里打开关于',[action('navigate_page',page='about')],'/about/'),
      ('unsupported','请另开浏览器标签装入关于',[action('navigate_page',page='about')],POST),
      ('independent','搜索失败也要回首页',[action('open_search',query='Harness'),action('navigate_page',page='home')],'/'),
      ('retry','查 Harness，临时失败再试一次',[action('open_search',query='Harness'),action('open_search',query='Harness')],POST),
      ('persistent','连续失败不要打开文章',[action('open_search',query='Harness'),action('open_search',query='Harness'),action('open_article',url='/compute/latency/')],POST),
      ('ambiguous','进入其中一个目录然后打开第一篇',[action('navigate_page',page='/harness/')],POST),
      ('skipped','打开标签页然后切英文',[action('switch_language',language='en',expectedPage=POST)],POST),
      ('summary','进入关于页并总结',[action('navigate_page',page='about')],'/about/'),
      ('same','保持中文',[action('switch_language',language='zh',expectedPage=POST)],POST),
      ('valid-chain','进标签列表并改英文',[action('navigate_page',page='tags'),action('switch_language',language='en',expectedPage='tags')],'/en/tags/')]
    passed = 0
    for key,q,steps,target in cases:
        pattern = '**/search-index.json'
        page.unroute(pattern)
        if key in ('retry','persistent','independent'):
            page.route(pattern, lambda r: r.fulfill(status=503),times=1 if key=='retry' else 3)
        visit(POST)
        replies.clear()
        final = '任务已完成' if key in ('placeholder','summary') else 'EN' if key=='short' else 'finished'
        ask(q,*steps,{'content':final},{'content':'corrected'})
        page.wait_for_function("""()=>{const t=document.querySelector('#echo-local output')?.textContent;return t && !/处理中|Working/.test(t)}""")
        msg=output.inner_text()
        ok=page.url==BASE+target and (msg=='corrected' if key in ('placeholder','summary') else msg==final if key in ['short','valid-chain','direct','read-error','fallback','repair-query'] else True)
        if key in ('retry','persistent','independent'):
            results = [json.loads(m['content'])['result'] for m in requests[-1]['messages'] if m['role']=='tool']
            assert results[0].get('error') == 'Search unavailable',results
            if key=='retry':
                ok = ok and len(results)>1 and results[1].get('total',0)>0
            if key=='persistent':
                ok = ok and results[1].get('error') == 'Search unavailable'
        if key=='same':
            ok = ok and msg==final
        passed += int(ok)
        print(key,ok,len(requests),page.url[len(BASE):],msg[:33],flush=True)
    print(f"Diagnostic replay: {passed}/{len(cases)} matched. Review each False result.")



if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL") or None)
        try:
            for width in (1440, 390):
                exercise(browser, width)
        finally:
            browser.close()
