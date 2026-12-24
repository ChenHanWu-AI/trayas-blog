"""Run against node scripts/echo/dev.mjs. Fixtures replace the model, never the site tools."""
import json
import os
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:48773"
API = "http://127.0.0.1:48772"
POST = "/harness/agent-runtime/"


def action(name, **args):
    return {"tool_calls": [{"id": "call-" + name, "type": "function",
                            "function": {"name": name, "arguments": json.dumps(args)}}]}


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
        requests.append(request.post_data_json)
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

    for prefix, target, message in (("/", "/en/tags/", "Local run complete"), ("/en/", "/tags/", "本地试跑完成")):
        visit(prefix)
        page.locator("#echo-local [data-demo]").last.click()
        page.wait_for_url(BASE + target)
        expect(output).to_contain_text(message)
        assert not page.evaluate("sessionStorage.getItem('trayas.echo.pending.v1')")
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
    assert "博客首页" in user["selection"] and user["page"]["path"] == POST
    assert len(requests[0]["tools"]) == 14 and page.url == BASE + POST
    ask("再讲讲", {"content": "follow-up"})
    expect(output).to_have_text("follow-up")
    assert json.loads(requests[0]["messages"][1]["content"])["history"][0]["answer"] == "mock explanation"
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
    expect(output).to_have_text("unavailable")
    assert "error" in json.loads(requests[-1]["messages"][-1]["content"])["result"]
    assert page.url == BASE + POST
    ask("读目录", *[action("get_current_article") for _ in range(3)], {"content": "bounded"})
    expect(output).to_have_text("bounded")
    assert len(requests) == 4 and requests[-1]["tools"] == []
    assert "error" in json.loads(requests[2]["messages"][-1]["content"])["result"]
    ask("打开标签页然后切英文", action("navigate_page", page="tags"),
        action("switch_language", language="en", expectedPage="tags"), {"content": "done"})
    page.wait_for_url(BASE + "/en/tags/")
    expect(output).to_have_text("done")
    assert [len(r["tools"]) for r in requests] == [14, 7, 7]
    assert [json.loads(r["messages"][-1]["content"])["current"]["path"] for r in requests[1:]] == ["/tags/", "/en/tags/"]
    visit("/series/claude-code/00/")
    target = page.locator("article h2").first.get_attribute("id")
    ask("跳到第一节并切换英文", action("jump_to_section", id=target),
        action("switch_language", language="en", expectedPage="/series/claude-code/00/"),
        {"content": "reader OK"})
    page.wait_for_url(BASE + "/en/series/claude-code/00/#*")
    expect(output).to_have_text("reader OK")
    assert json.loads(requests[-1]["messages"][-1]["content"])["current"]["section"] == page.locator("article h2").first.get_attribute("id")
    # Manual page change and an expired continuation must not issue any model request.
    key = "trayas.echo.pending.v1"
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


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL") or None)
        try:
            for width in (1440, 390):
                exercise(browser, width)
        finally:
            browser.close()
