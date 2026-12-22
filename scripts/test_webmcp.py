"""Run against the bundled examples after npm run check. Uses native browser tools."""
import json
import os
from urllib.parse import quote, unquote
from test_search import QuietHandler, ThreadingHTTPServer, Thread, partial, sync_playwright, expect

TOOLS = {"open_search", "switch_language", "get_current_article", "get_reading_context",
         "jump_to_section", "navigate_chapter"}
CALL = """async ([name, args]) => {
  const api = document.modelContext;
  const tool = (await api.getTools()).find(t => t.name === name);
  return await api.executeTool(tool, args);
}"""


def check(browser, origin, width, prefix, other):
    page = browser.new_page(viewport={"width": width, "height": 560})
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def tools(expected):
        page.wait_for_function("async n => (await document.modelContext.getTools()).length >= n", arg=len(expected))
        assert set(page.evaluate("async()=> (await document.modelContext.getTools()).map(t=>t.name)")) == expected

    def call(name, **args):
        return json.loads(page.evaluate(CALL, [name, args]))

    def navigate(name, url, **args):
        page.evaluate("a => { setTimeout(() => (" + CALL + ")(a), 0) }", [name, args])
        page.wait_for_url(url)

    def verify_section(index):
        page.wait_for_function("document.readyState === 'complete'")
        page.evaluate("""async () => {
          await document.fonts.ready;
          let previous = -1, stable = 0;
          for (let frame = 0; frame < 180; frame++) {
            await new Promise(requestAnimationFrame);
            stable = previous === scrollY ? stable + 1 : 0;
            if (stable >= 5) return;
            previous = scrollY;
          }
          throw Error('Fragment scrolling did not settle');
        }""")
        section = call("get_current_article")["sections"][index]
        assert unquote(page.url.split("#", 1)[1]) == section["id"]
        active = page.locator('#toc-list a[aria-current="location"]')
        assert unquote(active.get_attribute("href")) == "#" + section["id"]
        for link in page.locator(".reader-open, .mode-switch").all():
            assert unquote(link.get_attribute("href")).endswith("#" + section["id"])
        context = call("get_reading_context")
        assert (context["section"], context["title"]) == (section["id"], section["title"]), (page.url, context)

    page.goto(origin + prefix)
    assert page.evaluate("!!document.modelContext?.executeTool"), "Use a WebMCP-capable browser"
    tools({"open_search", "switch_language"})
    assert "error" in call("open_search", query="  ")
    result = call("open_search", query="Harness Engineering")
    path = prefix + "harness/agent-runtime/"
    assert result["results"][0]["url"] == path
    expect(page.locator("#search-input")).to_be_focused()
    page.keyboard.press("Enter")
    page.wait_for_url(origin + path)
    tools(TOOLS)
    article = call("get_current_article")
    assert article["title"] == page.locator("article h1").inner_text()
    assert article["path"] == path and article["sections"]
    assert "error" in call("jump_to_section", id="not-a-heading")
    assert call("get_reading_context")["section"] is None
    page.locator("a.reader-open").first.evaluate("a => a.click()")
    reader = "series/claude-code/00/"
    page.wait_for_url(origin + prefix + reader)
    tools(TOOLS)
    sections = call("get_current_article")["sections"]
    target = sections[-1]["id"]
    call("open_search", query="no-match-zzzzz")
    assert call("jump_to_section", id=target)["section"] == target
    expect(page.locator("#search-input")).to_be_hidden()
    page.wait_for_function("scrollY > 0")
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    ctx = call("get_reading_context")
    assert ctx["section"] == target and ctx["percent"] > 0, ctx
    pos = [s["id"] for s in sections].index(ctx["section"])
    for direction in ("prev", "next"):
        assert "error" in call("navigate_chapter", direction=direction)
    navigate("switch_language", origin + other + reader + "#*", language="en" if other == "/en/" else "zh")
    tools(TOOLS)
    verify_section(pos)
    def round_trip(route, index, expected):
        page.goto(origin + prefix + route)
        tools(expected)
        section_id = call("get_current_article")["sections"][index]["id"]
        assert call("jump_to_section", id=section_id)["section"] == section_id
        verify_section(index)
        for destination in (other, prefix):
            navigate("switch_language", origin + destination + route + "#*",
                     language="en" if destination == "/en/" else "zh")
            tools(expected)
            verify_section(index)

    page.set_viewport_size({"width": width, "height": 800})
    def repeat_jump():
        page.goto(origin + "/en/" + reader + "#close-the-loop")
        tools(TOOLS)
        verify_section(2)
        page.evaluate("scrollBy({top:-100,behavior:'instant'})")
        page.wait_for_function("document.querySelector('#toc-list a.cur').hash !== '#close-the-loop'")
        page.evaluate("scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'})")
        page.wait_for_function("document.querySelector('#toc-list a.cur').hash === '#verify-the-outcome'")
        assert call("jump_to_section", id="close-the-loop")["section"] == "close-the-loop"
        verify_section(2)

    def resize_reader():
        page.goto(origin + prefix + reader)
        tools(TOOLS)
        selected = call("get_current_article")["sections"][2]["id"]
        call("jump_to_section", id=selected)
        verify_section(2)
        before = page.evaluate("scrollY")
        page.set_viewport_size({"width": width, "height": 920})
        assert page.evaluate("scrollY") < before
        verify_section(2)
        page.set_viewport_size({"width": width, "height": 800})
        verify_section(2)
        navigate("switch_language", origin + other + reader + "#*",
                 language="en" if other == "/en/" else "zh")
        tools(TOOLS)
        verify_section(2)

    def encoded_heading():
        fragment = quote("让工具返回结果").lower()
        page.goto(origin + "/" + reader + "#" + fragment)
        tools(TOOLS)
        assert page.locator(":target").get_attribute("id") == "让工具返回结果"
        verify_section(2)
        navigate("switch_language", origin + "/en/" + reader + "#close-the-loop", language="en")
        tools(TOOLS)
        verify_section(2)

    if width == 1440:
        if prefix == "/":
            repeat_jump()
            encoded_heading()
        resize_reader()
    round_trip(reader, 2, TOOLS)
    round_trip("harness/agent-runtime/", 2, TOOLS)
    page.evaluate("scrollTo({top:0,behavior:'instant'})")
    page.wait_for_function("scrollY === 0")
    assert call("get_reading_context")["section"] is None
    navigate("switch_language", origin + other + "harness/agent-runtime/",
             language="en" if other == "/en/" else "zh")
    tools(TOOLS)
    assert call("get_reading_context")["section"] is None
    # Only one published chapter ships. Add adjacent links in memory to exercise both directions.
    for direction in ("prev", "next"):
        page.goto(origin + prefix + reader)
        tools(TOOLS)
        page.evaluate("""([dir,path]) => {
          const a = document.createElement('a');
          a.className = 'sn-link ' + dir;
          a.href = path;
          document.querySelector('.series-nav').append(a);
        }""", [direction, path])
        navigate("navigate_chapter", origin + path, direction=direction)
    page.goto(origin + prefix + reader)
    tools(TOOLS)
    page.evaluate("document.querySelector('article.post').dataset.altSections = '[]'")
    call("jump_to_section", id=target)
    navigate("switch_language", origin + other + reader, language="en" if other == "/en/" else "zh")
    tools(TOOLS)
    assert page.evaluate("location.hash") == ""
    assert call("get_reading_context")["section"] is None
    page.goto(origin + prefix + "compute/latency/")
    tools(TOOLS - {"navigate_chapter"})
    round_trip("compute/latency/", 1, TOOLS - {"navigate_chapter"})
    page.set_viewport_size({"width": width, "height": 3000})
    round_trip("compute/latency/", 0, TOOLS - {"navigate_chapter"})
    for index in (1, 0, 1):
        selected = call("get_current_article")["sections"][index]
        call("jump_to_section", id=selected["id"])
        verify_section(index)
    assert not errors, errors
    page.close()
    print(width, prefix, "all six native tools passed", flush=True)


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory="dist")) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL") or None,
                args=["--enable-experimental-web-platform-features", "--enable-blink-features=WebMCP"])
            print("Browser", browser.version)
            for width in (1440, 390):
                for prefix, other in (("/", "/en/"), ("/en/", "/")):
                    check(browser, "http://127.0.0.1:" + str(server.server_port), width, prefix, other)
            browser.close()
        finally:
            server.shutdown()
