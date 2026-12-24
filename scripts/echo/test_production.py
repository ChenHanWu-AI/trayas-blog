"""No live services, no persistent credentials."""
from http.client import HTTPConnection
from threading import Thread
from unittest.mock import patch
import tempfile,sqlite3,subprocess
from production import *

class Moderation(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_POST(self):
        assert self.headers['X-Admin-Key']==os.environ['TRAYAS_MODERATION_KEY']
        self.server.calls.append((self.path,json.loads(self.rfile.read(int(self.headers['Content-Length'])))))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{"ok":true,"changed":1}')


def check(folder):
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
            def req(path,status=200,data=None,auth=True,source=origin):
                c=HTTPConnection('127.0.0.1',app.server_port,timeout=5)
                h={'Host':'demo.invalid','Origin':source,'X-Trayas-Comments':'1','Content-Type':'application/json'}
                if auth:h['Authorization']=app.auth
                c.request('POST' if data else 'GET',path,json.dumps(data) if data else None,h)
                r=c.getresponse()
                body=r.read()
                c.close()
                assert r.status==status,(path,r.status)
                return body
            req('/admin/',401,auth=False)
            html=req('/admin/')
            assert b'48772' not in html and b'id="pane-echo"' not in html
            subprocess.run(['node','-e','new Function(require("fs").readFileSync(0,"utf8"))'],
                           input=html.split(b'<script nonce=')[1].split(b'>',1)[1].split(b'</script>')[0],check=True)
            req('/stats/')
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
    with tempfile.TemporaryDirectory() as tmp:check(tmp)
    print('PASS isolated admin HTTP, stats, moderation and withdrawal')
