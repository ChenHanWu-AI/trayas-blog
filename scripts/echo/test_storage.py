import datetime as dt
import os
import sqlite3
import tempfile
from pathlib import Path
from unittest.mock import patch
import dashboard
import artalk_local

db=sqlite3.connect(':memory:')
now=dt.datetime(2026,12,23,9,0)
def call(op, data, at=now, articles=(('key','title'),)):
    with db:
        return dashboard.request(db,dict(op=op,data=data,articles=articles),at)

for days,ua,visitor in [(0,'Mozilla','a'),(0,'Mozilla','a'),(1,'Mozilla','b'),(6,'GPTBot',''),(7,'Mozilla','c')]:
    call('visit',dict(ua=ua,path='/'+str(days)+'/',ref=str(days),visitor=visitor),now-dt.timedelta(days=days))
s=call('stats',{})['stats']
assert (s['today_uv'],s['week_uv'],s['today_pv'],s['week_pv'])==(1,2,2,3)
assert s['hours']['09']==2 and sum(s['hours'].values())==2
assert s['today_bots']==0 and s['week_bots']==1 and s['ai_bots_week'][0]['name']=='GPTBot'
assert len(s['top_ref_week'])==len(s['top_pages_week'])==2 and len(s['top_ref_today'])==1
for i in range(23):
    call('public',dict(action='add',nick='Reader',content=str(i),article='key'))
query=dict(action='list',filter='pending',article='',q='',page=2)
assert len(call('admin',query)['items'])==3
assert call('admin',dict(query,q='22',page=1))['total']==1
assert not call('admin',dict(action='approve',id=1),articles=())['ok']
assert call('admin',query,articles=())['total']==0
with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'example.db'
    fixture=sqlite3.connect(path)
    fixture.executescript('''
        CREATE TABLE users(id,name,email);
        CREATE TABLE comments(id INTEGER,user_id,content,created_at,page_key,is_pending,is_pinned,deleted_at);
        INSERT INTO comments VALUES(1,1,'fixture','','key',1,0,NULL),(2,2,'hidden','','gone',0,0,NULL);
    ''')
    fixture.close()
    with patch.dict(os.environ,TRAYAS_ARTALK_DB=str(path)):
        articles={'key':'title'}
        assert artalk_local.dispatch(dict(query,page=1),articles)['total']==1
        calls=[]
        def mock(path,body):
            calls.append(path)
            return dict(ok=True,changed=1)
        for action in ['pin','approve','delete','restore']:
            assert artalk_local.dispatch(dict(action=action,id=1,value=True),articles,mock)['ok']
            assert not artalk_local.dispatch(dict(action=action,id=2,value=True),articles,mock)['ok']
        assert len(calls)==4
print('PASS local time windows, UV, agents, search, pagination, withdrawal, Artalk fixture')
