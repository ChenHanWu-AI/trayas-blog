"""Isolated integration checks. Run with both Echo ports free."""
import os
import secrets
import subprocess
import sys
import tempfile
import time
from playwright.sync_api import Error as PlaywrightError, sync_playwright, expect

preview_port = int(os.getenv('PUBLIC_ECHO_PORT', '48773'))
origin = f'http://127.0.0.1:{preview_port}'


def wait_for_services(request, processes):
    """Check both HTTP endpoints. The database can exist before Astro is listening."""
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        if any(process.poll() is not None for process in processes):
            raise RuntimeError('Echo test service exited during startup')
        try:
            admin = request.get(origin + '/admin/', timeout=3000)
            status = request.post(f'http://127.0.0.1:{preview_port-1}/status',
                                  headers={'Origin': origin}, timeout=3000)
        except PlaywrightError:
            time.sleep(.4)
            continue
        assert admin.ok and status.ok, (admin.status, status.status)
        return
    raise TimeoutError('Echo test services did not both become reachable')


def test(browser, password):
    anon = browser.new_context()
    assert anon.request.get(origin+'/admin/').status == 401
    assert anon.request.get(origin+'/admin/stats').status == 401
    assert anon.request.post(f'http://127.0.0.1:{preview_port-1}/settings',headers={'Origin':origin},
                             data={'action':'clear'}).status==403
    assert anon.request.post(f'http://127.0.0.1:{preview_port-1}/settings',headers={'Origin':origin},
                             data={'action':'getHotwords'}).status==403
    for data in ({'action':'getModel'},
                 {'action':'configure','provider':'compatible','baseUrl':'https://example.com','model':'m','key':'k'}):
        assert anon.request.post(f'http://127.0.0.1:{preview_port-1}/settings',headers={'Origin':origin},
                                 data=data).status==403
    reader = anon.new_page()
    reader.goto(origin+'/harness/agent-runtime/')
    reader.locator('.comments textarea').fill('双语测试 <b>plain</b>')
    reader.locator('.comments button').click()
    expect(reader.locator('.comments output')).to_contain_text('等待审核')
    reader.goto(origin+'/en/harness/agent-runtime/')
    expect(reader.locator('.comments p')).to_have_count(0)
    bot=browser.new_context(user_agent='ChatGPT-User')
    assert bot.request.get(origin+'/').ok
    bot.close()
    admin=browser.new_context(http_credentials={'username':'admin','password':password,'origin':origin})
    p=admin.new_page()
    p.set_default_timeout(12000)
    p.on('dialog',lambda d:d.accept())
    p.on('pageerror',lambda e:print(str(e)[:130]))
    p.goto(origin+'/admin/')
    expect(p.locator('#sync')).to_have_text('已同步')
    expect(p.locator('#m-ai')).to_have_text('1')
    expect(p.locator('#m-comments')).to_have_text('1')
    for width in [1440,390]:
        p.set_viewport_size({'width':width,'height':860})
        for pane in ['overview','comments','settings','echo']:
            p.locator('[data-pane="'+pane+'"]').click()
            expect(p.locator('#pane-'+pane)).to_be_visible()
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,pane)
    p.locator('[data-pane="overview"]').click()
    p.locator('[data-range="today"]').click()
    expect(p.locator('#trend-title')).to_have_text('今日 24 小时')
    p.locator('[data-pane="comments"]').click()
    p.locator('[data-filter="pending"]').click()
    expect(p.locator('.c-body')).to_have_text('双语测试 <b>plain</b>')
    p.get_by_role('button',name='审核通过',exact=True).click()
    expect(p.locator('.c-body')).to_have_count(0)
    p.locator('[data-filter="all"]').click()
    p.get_by_role('button',name='置顶',exact=True).click()
    expect(p.locator('.c-meta')).to_contain_text('已置顶')
    reader.reload()
    expect(reader.locator('.comments p')).to_have_text('双语测试 <b>plain</b>')
    expect(reader.locator('.comments strong')).to_contain_text('Pinned')
    p.get_by_role('button',name='取消置顶',exact=True).click()
    expect(p.get_by_role('button',name='置顶',exact=True)).to_be_visible()
    p.get_by_role('button',name='删除',exact=True).click()
    expect(p.locator('.c-body')).to_have_count(0)
    p.locator('[data-filter="deleted"]').click()
    p.get_by_role('button',name='恢复',exact=True).click()
    expect(p.locator('.c-body')).to_have_count(0)
    p.locator('[data-filter="all"]').click()
    expect(p.locator('.c-body')).to_have_count(1)
    p.goto(origin+'/stats/')
    expect(p.locator('#report')).to_contain_text('七日明细')
    p.goto(origin+'/admin/#echo')
    p.locator('#key').fill('sk-'+secrets.token_hex(20))
    p.locator('#save').click()
    expect(p.locator('#model')).to_have_text('已配置')
    expect(p.locator('#use-hotwords')).to_be_disabled()
    p.locator('#hotwords').fill('关于页，Claude Code')
    p.locator('#save-hotwords').click()
    expect(p.locator('#hotword-notice')).to_contain_text('已保存')
    p.reload()
    expect(p.locator('#hotwords')).to_have_value('关于页,Claude Code')
    expect(p.locator('#model')).to_have_text('已配置')
    p.locator('#clear').click()
    expect(p.locator('#model')).to_have_text('未配置')
    print('PASS login, stats, report, mobile, moderation, bilingual, Echo proxy',flush=True)


if __name__=='__main__':
    import socket
    for port in (preview_port-1,preview_port):
        with socket.socket() as check:
            check.bind(('127.0.0.1', port))
    with tempfile.TemporaryDirectory() as tmp:
        password=secrets.token_hex(24)
        env=dict(os.environ, TRAYAS_ADMIN_PASSWORD=password,TRAYAS_ADMIN_USER='admin',
                 TRAYAS_DATA_DIR=tmp,TRAYAS_STATS='1',DEEPSEEK_API_KEY='')
        env.pop('TRAYAS_ADMIN_PASSWORD')
        # The optional historical diagnostic replaces the normal browser suite.
        env.pop('ECHO_DIAGNOSTIC', None)
        env.update(TRAYAS_LOCAL_SETUP='1',TRAYAS_BRIDGE=secrets.token_urlsafe(36))
        processes=[]
        try:
            for cmd in [['node','scripts/echo/dev.mjs'],[sys.executable,'-B','scripts/echo/server.py']]:
                processes.append(subprocess.Popen(cmd,env=env,stdout=subprocess.DEVNULL))
            with sync_playwright() as pw:
                browser=pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL') or None)
                first=browser.new_page()
                wait_for_services(first.request, processes)
                first.goto(origin+'/admin/')
                first.locator('[name=first]').fill(password)
                first.locator('[name=second]').fill(password)
                with first.expect_response(lambda r: r.request.method=='POST' and r.url.endswith('/admin/')) as setup:
                    first.locator('button').click(no_wait_after=True)
                assert setup.value.status==303
                first.close()
                env.pop('TRAYAS_BRIDGE')
                env['TRAYAS_ADMIN_PASSWORD']=password
                test(browser,password)
                browser.close()
            for script in ('test_voice.py', 'test_admin.py', 'test_browser.py',
                           'test_delivery.py', 'test_patch_lab.py', 'test_boundaries.py'):
                subprocess.run([sys.executable,'-X','utf8','-B','scripts/echo/'+script],env=env,check=True)
            subprocess.run([sys.executable, '-B', 'scripts/echo/test_production.py', '--browser'], env=env, check=True)
        finally:
            for proc in processes:
                if proc.poll() is None:
                    proc.terminate()
                proc.wait()
