"""Loopback adapter for an existing HTTPS reverse proxy, stats exporter and moderation API."""
import base64
import hmac
import json
import os
import re
from pathlib import Path
import secrets
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from artalk_local import dispatch
from sqlite3 import Error as DatabaseError
from http.client import HTTPException

TEMPLATE = Path(__file__).with_name("admin.html")


def template(nonce):
    html = TEMPLATE.read_text("utf8")
    settings = ('<section id="pane-settings" class="pane" hidden><h1>说明</h1>'
                '<div class="panel">数据来自本站统计快照和 Artalk。评论仅显示已发布文章。'
                '统计每分钟重读快照，评论每 15 秒刷新。</div></section>')
    # Require complete, distinct local sections in source order. Never ship a partial template.
    names = ('menu', 'status', 'panes', 'bindings')
    if re.findall(r'/?local:[\w-]+', html) != [prefix + n for n in names for prefix in ('local:', '/local:')]:
        raise ValueError('Invalid local admin sections')
    parts = []
    for name in names:
        marker = '/* {} */' if name == 'bindings' else '<!-- {} -->'
        start, end = marker.format('local:' + name), marker.format('/local:' + name)
        if start not in html or end not in html:
            raise ValueError('Invalid local admin section')
        prefix, _, rest = html.partition(start)
        parts.append(prefix)
        if name == 'panes':
            parts.append(settings)
        html = rest.partition(end)[2]
    html = ''.join(parts) + html
    placeholder = '__TRAYAS_NONCE__'
    if html.count(placeholder) != 1 or not re.search(r'<script\b[^>]*\snonce\s*=\s*"__TRAYAS_NONCE__"', html, re.I):
        raise ValueError('Invalid admin script nonce slot')
    return html.replace(placeholder, nonce).encode()


def required(key):
    v=os.environ[key]
    if not v.strip():
        raise ValueError(key)
    return v


class Adapter(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def reply(self,status,data=b'',nonce=None):
        self.send_response(status)
        if status==401:
            self.send_header('WWW-Authenticate','Basic realm="Blog", charset="UTF-8"')
        self.send_header('Cache-Control','private, no-store')
        self.send_header('X-Robots-Tag','noindex, nofollow')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Type','text/html; charset=utf-8' if nonce else 'application/json')
        if nonce:
            self.send_header('Content-Security-Policy',f"default-src 'none'; script-src 'nonce-{nonce}'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def handle_request(self):
        if self.headers.get('Host')!=urlsplit(self.server.origin).netloc:
            return self.reply(403)
        if not hmac.compare_digest(self.headers.get('Authorization','').encode(),self.server.auth):
            return self.reply(401)
        path=urlsplit(self.path).path
        if self.command=='GET' and path in ('/admin/','/stats/'):
            nonce=secrets.token_urlsafe(24)
            return self.reply(200,template(nonce),nonce)
        if (self.command,path) not in (('GET','/admin/stats'),('POST','/admin/comments')):
            return self.reply(404)
        entries=json.loads(self.server.index.read_text('utf8'))
        articles={p['commentKey']:p['title'] for p in entries if p.get('lang')=='zh' and p.get('commentKey')}
        if self.command=='GET':
            snapshot=json.loads(self.server.stats.read_text('utf8'))
            if not isinstance(snapshot.get('last7'),list):raise ValueError()
            counts=dispatch(dict(action='list',filter='all',page=1),articles)['counts']
            # Only forward the fields used in the report, never exporter configuration.
            fields={'hours','updated','rules_version','last7','bot_pages'}
            for period in ('today','week'):
                fields.update(period+'_'+s for s in ('uv','pv','bots'))
                fields.update(s+'_'+period for s in ('ai_bots','bot_groups','top_pages','top_ref'))
            result=dict(stats={k:snapshot[k] for k in fields if k in snapshot},
                        counts=dict(posts=len(articles),comments=counts['all']))
        else:
            if (self.headers.get('Origin')!=self.server.origin or self.headers.get('X-Trayas-Comments')!='1'
                    or self.headers.get_content_type()!='application/json'):
                return self.reply(403)
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=8192:return self.reply(400)
            data=json.loads(self.rfile.read(size))
            if not isinstance(data,dict):return self.reply(400)
            result=dispatch(data,articles)
        self.reply(200,json.dumps(result).encode())

    def do_GET(self):
        try:self.handle_request()
        except (OSError,ValueError,KeyError,TypeError,RuntimeError,DatabaseError,HTTPException):
            self.reply(503)

    do_POST=do_GET


def create(port):
    root=Path(required('TRAYAS_DIST')).resolve()
    origin=required('TRAYAS_ORIGIN')
    u=urlsplit(origin)
    if not u.hostname or u.scheme!='https' or u.username or origin!='https://'+u.netloc:
        raise ValueError('HTTPS origin required')
    stats=Path(required('TRAYAS_STATS_JSON')).resolve()
    database=Path(required('TRAYAS_ARTALK_DB')).resolve()
    if any(p.is_relative_to(root) or not p.is_file() for p in (stats,database)):
        raise ValueError('Runtime data must be outside dist')
    login=required('TRAYAS_ADMIN_USER')+':'+required('TRAYAS_ADMIN_PASSWORD')
    required('TRAYAS_MODERATION_KEY')
    if not 1<=int(required('TRAYAS_MODERATION_PORT'))<=65535:raise ValueError()
    if not (root/'search-index.json').is_file():raise ValueError('Missing published index')
    server=ThreadingHTTPServer(('127.0.0.1',port),Adapter)
    server.auth=b'Basic '+base64.b64encode(login.encode())
    server.origin,server.index,server.stats=origin,root/'search-index.json',stats
    return server


if __name__=='__main__':
    with create(int(os.getenv('TRAYAS_ADMIN_PORT','48779'))) as app:
        app.serve_forever()
