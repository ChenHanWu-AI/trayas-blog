"""No live services, no persistent credentials."""
from http.client import HTTPConnection
from threading import Thread
from unittest.mock import patch
import tempfile,sqlite3,subprocess,sys
from production import *

class Moderation(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_POST(self):
        assert self.headers['X-Admin-Key']==os.environ['TRAYAS_MODERATION_KEY']
        self.server.calls.append((self.path,json.loads(self.rfile.read(int(self.headers['Content-Length'])))))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{"ok":true,"changed":1}')


def check_template():
    src = TEMPLATE.read_text('utf8')
    for marker in ('<!-- local:menu -->', '<!-- /local:status -->', '<!-- local:panes -->',
                   '/* /local:bindings */', '__TRAYAS_NONCE__'):
        for invalid in (src.replace(marker, ''), src + marker):
            with patch.object(Path, 'read_text', return_value=invalid):
                try:
                    template('fixture')
                except ValueError:
                    continue
                raise AssertionError('invalid marker accepted: ' + marker)
    with patch.object(Path, 'read_text', return_value=src.replace('<script nonce=', '<script\n nonce = ')):
        assert b'nonce = "fixture"' in template('fixture')


def check_browser(req, origin):
    from playwright.sync_api import sync_playwright, expect

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL') or None)
        for path, width in (('/admin/', 1440), ('/stats/', 390)):
            page = browser.new_page(viewport=dict(width=width, height=850))
            errors, calls = [], []
            page.on('pageerror', lambda e: errors.append(type(e).__name__))
            page.on('console', lambda m: errors.append(m.type) if m.type == 'error' else None)

            def serve(route):
                request = route.request
                endpoint = urlsplit(request.url).path
                calls.append(endpoint)
                if request.url != origin + endpoint:
                    return route.abort()
                if endpoint == '/webmcp.json':
                    return route.fulfill(json={k: dict(articles=[], columns=[], solutions=[]) for k in ('zh','en')})
                if endpoint not in (path, '/admin/stats', '/admin/comments'):
                    return route.abort()
                data = request.post_data_json if request.method == 'POST' else None
                if data:
                    assert data['action'] in ('articles', 'list')
                body, headers = req(endpoint, data=data, with_headers=True)
                route.fulfill(body=body, headers=headers)

            page.route('**/*', serve)
            page.goto(origin + path)
            expect(page.locator('#sync')).to_have_text('已同步')
            if path == '/stats/':
                expect(page.locator('#report')).to_be_visible()
            page.locator('[data-range="today"]').click()
            expect(page.locator('#m-pv')).to_have_text('77')
            page.locator('[data-pane="comments"]').click()
            expect(page.locator('.c-body')).to_have_text('fixture')
            page.locator('[data-pane="settings"]').click()
            expect(page.locator('#pane-settings')).to_be_visible()
            assert not page.locator('#pane-echo,#hotword-form,#credentials,[data-pane="echo"]').count()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert '/admin/settings' not in calls and not errors, (path, errors)
            page.close()
        browser.close()
    print('PASS production dashboard with adapter CSP, statistics, comments and mobile report')


def check(folder, browser=False):
    root=Path(folder)
    dist=root/'dist'
    dist.mkdir()
    index=dist/'search-index.json'
    index.write_text('[{"lang":"zh","title":"Published","commentKey":"demo"}]')
    stats=root/'stats.json'
    stats.write_text('{"today_pv":77,"last7":[],"private":"hidden"}')
    db=root/'test.sqlite3'
    con=sqlite3.connect(db)
    con.executescript("""
    CREATE TABLE users(id,name,email);
    CREATE TABLE comments(id INTEGER,user_id,content,created_at,page_key,is_pending,is_pinned,deleted_at);
    INSERT INTO comments VALUES(1,1,'fixture','','demo',1,0,NULL),(2,2,'withdrawn','','gone',0,0,NULL);
    """)
    con.close()
    origin='https://demo.invalid'
    with ThreadingHTTPServer(('127.0.0.1',0),Moderation) as mock:
        mock.calls=[]
        Thread(target=mock.serve_forever,daemon=True).start()
        with patch.dict(os.environ,TRAYAS_ADMIN_USER='test',TRAYAS_ADMIN_PASSWORD=secrets.token_hex(),
                        TRAYAS_DIST=str(dist),TRAYAS_ARTALK_DB=str(db),TRAYAS_STATS_JSON=str(stats),
                        TRAYAS_ORIGIN=origin,TRAYAS_MODERATION_PORT=str(mock.server_port),TRAYAS_MODERATION_KEY=secrets.token_hex()),create(0) as app:
            Thread(target=app.serve_forever,daemon=True).start()
            def req(path,status=200,data=None,auth=True,source=origin,with_headers=False):
                c=HTTPConnection('127.0.0.1',app.server_port,timeout=5)
                h={'Host':'demo.invalid','Origin':source,'X-Trayas-Comments':'1','Content-Type':'application/json'}
                if auth:h['Authorization']=app.auth
                c.request('POST' if data else 'GET',path,json.dumps(data) if data else None,h)
                r=c.getresponse()
                body=r.read()
                c.close()
                assert r.status==status,(path,r.status)
                if with_headers:
                    return body, dict(r.getheaders())
                return body
            req('/admin/',401,auth=False)
            html=req('/admin/')
            assert b'48772' not in html and b'id="pane-echo"' not in html
            assert not any(text in html for text in (b'/admin/settings', b'vocabulary(', b"$('key')", b"$('hotword-form')"))
            subprocess.run(['node','-e','new Function(require("fs").readFileSync(0,"utf8"))'],
                           input=html.split(b'<script nonce=')[1].split(b'>',1)[1].split(b'</script>')[0],check=True)
            req('/stats/')
            if browser:
                check_browser(req, origin)
            helper=html.split(b'function pageLink(path)')[1].split(b'function renderList')[0]
            subprocess.run(['node','-e','function pageLink(path)'+helper.decode()+
                "if(pageLink('/tags/%E8%A7%82/')!=='/tags/%E8%A7%82/' || pageLink('/tags/%/')!=='/tags/%25/') process.exit(1)"],check=True)
            result=json.loads(req('/admin/stats'))
            assert result['counts']==dict(posts=1,comments=1) and result['stats']==dict(today_pv=77,last7=[])
            path='/admin/comments'
            req(path,403,dict(action='delete',id=1),source='https://else.invalid')
            assert not json.loads(req(path,data=dict(action='delete',id=2)))['ok']
            for action in ['approve','pin','delete','restore']:
                assert json.loads(req(path,data=dict(action=action,id=1,value=True)))['ok']
            assert len(mock.calls)==4
            index.write_text('[]')
            assert not json.loads(req(path,data=dict(action='delete',id=1)))['ok']
            app.shutdown()
        mock.shutdown()


if __name__=='__main__':
    check_template()
    with tempfile.TemporaryDirectory() as tmp:check(tmp, '--browser' in sys.argv)
    print('PASS isolated admin HTTP, stats, moderation and withdrawal')
