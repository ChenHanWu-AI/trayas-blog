"""Use the real local dashboard with an isolated sidecar. No paid requests."""
import os
import secrets
from http.client import HTTPConnection
from threading import Thread

from playwright.sync_api import expect, sync_playwright

import model
import server


def connect(page, home, sidecar):
    """Change provider, reject a silent key reuse, then return to the default."""
    page.locator("#provider").select_option("deepseek")
    old = sidecar.config, sidecar.key
    assert old[0] == model.DEFAULT and not page.locator("#base-url").is_editable()
    page.locator("#provider").select_option("compatible")
    page.locator("#base-url").fill("https://models.example.com/v1/")
    page.locator("#model-name").fill("vendor/model-1")
    page.locator("#save").click()
    expect(page.locator("#notice")).to_contain_text("重新填写密钥")
    assert (sidecar.config, sidecar.key) == old
    # A pending key belongs to the address shown when it was typed. Other fields keep it.
    page.locator("#key").fill("pending-token")
    page.locator("#model-name").fill("vendor/model-1")
    expect(page.locator("#key")).to_have_value("pending-token")
    page.locator("#base-url").press("End")
    expect(page.locator("#key")).to_have_value("pending-token")
    page.locator("#base-url").press("Backspace")
    expect(page.locator("#key")).to_have_value("")
    expect(page.locator("#notice")).to_contain_text("地址已修改")
    page.locator("#key").fill("pending-token")
    page.locator("#provider").select_option("openai")
    expect(page.locator("#key")).to_have_value("")
    page.locator("#provider").select_option("compatible")
    page.locator("#model-name").fill("vendor/model-1")
    assert (sidecar.config, sidecar.key) == old
    page.locator("#base-url").fill("http://models.example.com/v1")
    page.locator("#key").fill("other-token")
    page.locator("#save").click()
    expect(page.locator("#notice")).to_contain_text("HTTPS")
    assert (sidecar.config, sidecar.key) == old
    page.locator("#base-url").fill("https://models.example.com/v1/")
    page.locator("#key").fill("other-token")
    page.locator("#save").click()
    expect(page.locator("#notice")).to_contain_text("已保存")
    assert sidecar.config == ("compatible", "https://models.example.com/v1", "vendor/model-1")
    assert sidecar.key == "other-token"
    expect(home.locator(".echo-mode")).to_contain_text("自定义模型")
    assert "models.example.com" not in home.content()
    page.reload()
    expect(page.locator("#base-url")).to_have_value("https://models.example.com/v1")
    expect(page.locator("#model-name")).to_have_value("vendor/model-1")
    # The same address may keep its key while the model changes.
    page.locator("#model-name").fill("vendor/model-2")
    page.locator("#save").click()
    expect(page.locator("#notice")).to_contain_text("已保存")
    assert sidecar.config.model == "vendor/model-2" and sidecar.key == "other-token"
    page.locator("#provider").select_option("deepseek")
    expect(page.locator("#base-url")).to_have_value(model.DEFAULT.base)
    expect(page.locator("#model-name")).to_have_value(model.DEFAULT.model)
    page.locator("#key").fill(old[1])
    page.locator("#save").click()
    expect(page.locator("#notice")).to_contain_text("已保存")
    assert (sidecar.config, sidecar.key) == old
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def exercise(browser, port, width, scheme, sidecar):
    auth = {"username": os.getenv("TRAYAS_ADMIN_USER") or "admin","password": os.environ["TRAYAS_ADMIN_PASSWORD"],"origin":server.ORIGIN}
    context = browser.new_context(http_credentials=auth,viewport={"width": width, "height": 810}, color_scheme=scheme)
    errors = []

    def bridge(route):
        # Forward to a disposable instance, never to the user's live settings.
        request = route.request
        path = request.url.rsplit("/", 1)[-1]
        if path not in ("settings", "status"):
            errors.append("unexpected endpoint")
            return route.abort()
        conn = HTTPConnection("127.0.0.1", port, timeout=4)
        headers = {k: v for k, v in request.headers.items() if k in ("content-type", "origin")}
        if path=="settings":
            import base64
            headers["Authorization"]="Basic "+base64.b64encode((auth["username"]+":"+auth["password"]).encode()).decode()
        try:
            conn.request(request.method, "/" + path, request.post_data_buffer, headers=headers)
            response = conn.getresponse()
            data = response.read()
            if sidecar.key and sidecar.key.encode() in data:
                errors.append("key echoed")
            route.fulfill(status=response.status, headers=dict(response.getheaders()), body=data)
        finally:
            conn.close()

    context.route(f"http://127.0.0.1:{server.PORT-1}/**", bridge)
    context.route("**/admin/settings",bridge)
    home = context.new_page()
    home.goto(server.ORIGIN + "/")
    home.locator(".echo-toggle").click()
    assert not home.locator(".echo-settings").count()
    page=context.new_page()
    page.goto(server.ORIGIN+"/admin/#echo")
    assert not page.locator(".echo-toggle").count()
    page.set_default_timeout(8000)
    expect(page.locator("#model")).to_have_text("未配置")
    assert page.url == server.ORIGIN + "/admin/#echo"
    assert page.locator("#key").get_attribute("type") == "password"
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator("#key").fill("unsaved input")
    page.locator('[data-pane="overview"]').click()
    expect(page.locator("#key")).to_have_value("")
    expect(page.locator("#zh")).to_have_text("2")
    expect(page.locator("#en")).to_have_text("2")
    expect(page.locator("#catalog .row")).to_have_count(7)
    page.locator('[data-pane="settings"]').click()
    expect(page.locator("#pane-settings")).to_be_visible()
    page.locator('[data-pane="echo"]').click()
    for _ in range(2):
        dummy = "sk-" + secrets.token_hex(20)
        page.locator("#key").fill(dummy)
        with page.expect_response("**/settings") as saved:
            page.locator("#save").click()
        assert saved.value.ok and sidecar.key == dummy
        expect(page.locator("#model")).to_have_text("已配置")
        expect(home.locator(".echo-mode")).to_contain_text("DeepSeek")
        assert dummy not in page.content() and not page.locator("#key").input_value()
        storage = page.evaluate("JSON.stringify([localStorage,sessionStorage])")
        assert dummy not in storage and dummy not in home.content()
    page.locator('#use-hotwords').check()
    page.locator('#hotwords').fill('Harness，关于页\nHARNESS, 解决方案')
    page.locator('#save-hotwords').click()
    expect(page.locator('#hotword-notice')).to_contain_text('已保存')
    assert sidecar.key==dummy
    page.reload()
    expect(page.locator('#hotwords')).to_have_value('Harness,关于页,解决方案')
    page.locator('#hotwords').fill('   ')
    page.locator('#save-hotwords').click()
    expect(page.locator('#hotword-notice')).to_contain_text('请检查')
    assert sidecar.vocabulary.read()['words']=='Harness,关于页,解决方案'
    page.locator('#use-hotwords').uncheck()
    page.locator('#save-hotwords').click()
    expect(page.locator('#voice-mode')).to_contain_text('SenseVoice')
    page.locator("#key").fill("invalid")
    page.locator("#save").click()
    expect(page.locator("#notice")).to_contain_text("格式有误")
    assert sidecar.key == dummy
    page.reload()
    expect(page.locator("#model")).to_have_text("已配置")
    assert not page.locator("#key").input_value()
    connect(page, home, sidecar)
    page.locator("#clear").click()
    expect(page.locator("#model")).to_have_text("未配置")
    expect(home.locator(".echo-mode")).to_contain_text("固定步骤试跑")
    assert not sidecar.key and not errors
    context.close()
    print(width, scheme, "local dashboard, replace, invalid, clear and sync OK")


if __name__ == "__main__":
    with server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler) as sidecar:
        port = sidecar.server_port
        server.HOST = f"127.0.0.1:{port}"
        import tempfile
        from pathlib import Path
        temp=tempfile.TemporaryDirectory()
        sidecar.vocabulary=server.Vocabulary(True,Path(temp.name)/'test.json')
        sidecar.voice = None
        sidecar.key = ""
        sidecar.config = model.DEFAULT
        Thread(target=sidecar.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL") or None)
                try:
                    for width, scheme in [(1440, "light"), (390, "dark")]:
                        exercise(browser, port, width, scheme, sidecar)
                finally:
                    browser.close()
        finally:
            sidecar.shutdown()
            temp.cleanup()
