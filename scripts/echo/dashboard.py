"""Private local storage. Invoked by dev.mjs on stdin, never served by Astro."""
import collections
import datetime as dt
import json
import os
from pathlib import Path
import re
import sqlite3
import sys

ZONE = dt.timezone(dt.timedelta(hours=8))
AI = ('GPTBot OAI-SearchBot ChatGPT-User ClaudeBot Claude-User Claude-SearchBot '
      'PerplexityBot Perplexity-User Google-Extended Bytespider CCBot Amazonbot '
      'Applebot-Extended Meta-ExternalAgent Gemini-Deep-Research MistralAI-User '
      'Claude-Agent Claude-Code Google-Agent Kimi-User ExaUser MiniMaxAgent Devin').split()
SEARCH = 'Googlebot bingbot Baiduspider Applebot YandexBot Sogou DuckDuckBot'.split()


def classify(ua):
    for group, names in [('AI', AI), ('搜索引擎', SEARCH)]:
        for name in names:
            if name.lower() in ua.lower():
                return group, name
    if re.search('bot|crawler|spider|scrapy|curl/|wget/|python-requests', ua, re.I):
        return '未识别', '其他爬虫'
    return '', ''


def report(db, now):
    days = [(now.date() - dt.timedelta(days=i)).isoformat() for i in reversed(range(7))]
    today = days[-1]
    db.execute('DELETE FROM visits WHERE day < ?', (days[0],))
    week = db.execute('SELECT * FROM visits WHERE day BETWEEN ? AND ?', (days[0], today)).fetchall()
    stats = dict(updated=now.strftime('%Y-%m-%d %H:%M'), rules_version='local-1', last7=[])
    for day in days:
        rows = [r for r in week if r['day'] == day]
        humans = [r for r in rows if not r['bot']]
        stats['last7'].append(dict(date=day[5:], pv=len(humans), uv=len({r['visitor'] for r in humans}),
                                   bots=len(rows)-len(humans)))
    hours = collections.Counter(r['hour'] for r in humans)
    stats['hours'] = {f'{i:02}': hours[i] for i in range(24)}

    def rank(data, field, label):
        counts = collections.Counter(r[field] for r in data if r[field])
        return [{label: k, 'hits': v} for k, v in counts.most_common()]
    for period, data in [('today', rows), ('week', week)]:
        people = [r for r in data if not r['bot']]
        bots = [r for r in data if r['bot']]
        stats[period+'_pv'] = len(people)
        stats[period+'_uv'] = len({r['visitor'] for r in people})
        stats[period+'_bots'] = len(bots)
        stats['top_pages_'+period] = rank(people, 'path', 'path')
        stats['top_ref_'+period] = rank(people, 'ref', 'ref')
        stats['ai_bots_'+period] = rank([r for r in bots if r['family']=='AI'], 'bot', 'name')
        groups = rank(bots, 'family', 'name')
        for g in groups:
            g['items'] = rank([r for r in bots if r['family']==g['name']], 'bot', 'name')
        stats['bot_groups_'+period] = groups
    stats['bot_pages'] = rank(bots, 'path', 'path')
    return stats


def request(db, payload, now):
    db.row_factory = sqlite3.Row
    db.executescript("""
        CREATE TABLE IF NOT EXISTS visits(day TEXT,hour INTEGER,path TEXT,visitor TEXT,ref TEXT,family TEXT,bot TEXT);
        CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY,page_key TEXT,nick TEXT,content TEXT,
          created_at TEXT,pending INTEGER DEFAULT 1,pinned INTEGER DEFAULT 0,deleted INTEGER DEFAULT 0);
        DROP TABLE IF EXISTS temp.published;
        CREATE TEMP TABLE published(key TEXT PRIMARY KEY,title TEXT);
    """)
    op, data = payload['op'], payload['data']
    if op == 'visit':
        family, bot = classify(data['ua'])
        db.execute('DELETE FROM visits WHERE day < ?', ((now.date()-dt.timedelta(days=6)).isoformat(),))
        db.execute('INSERT INTO visits VALUES(?,?,?,?,?,?,?)', (
            now.date().isoformat(), now.hour, data['path'], '' if bot else data['visitor'],
            '' if bot else data['ref'], family, bot))
        return {'ok': True}
    db.executemany('INSERT INTO published VALUES(?,?)', payload['articles'])
    if payload.get('artalk'):
        from artalk_local import dispatch
        articles = dict(payload['articles'])
        if op == 'admin':
            return dispatch(data, articles)
        if op != 'stats':
            raise ValueError()
        result = dispatch(dict(action='list', filter='all', page=1),articles)
        return dict(stats=report(db,now), counts=dict(posts=len(articles),comments=result['counts']['all']))
    action = data.get('action')
    base = ' FROM comments JOIN published ON page_key=key '
    if op == 'public':
        key = data.get('article')
        if not db.execute('SELECT 1 FROM published WHERE key=?', (key,)).fetchone():
            raise ValueError()
        if action == 'add':
            nick, body = data['nick'].strip(), data['content'].strip()
            if not body or len(body)>2000 or len(nick)>64:
                raise ValueError()
            db.execute('INSERT INTO comments(page_key,nick,content,created_at) VALUES(?,?,?,?)',
                       (key,nick,body,now.strftime('%Y-%m-%d %H:%M:%S')))
            return {'ok': True}
        if action != 'list':
            raise ValueError()
        return {'items': [dict(r) for r in db.execute(
            'SELECT nick,content,pinned,created_at'+base+
            'WHERE page_key=? AND NOT pending AND NOT deleted ORDER BY pinned DESC,id DESC',(key,))]}
    counts = {k: db.execute('SELECT count(*)'+base+'WHERE '+cond).fetchone()[0]
              for k,cond in [('all','NOT deleted'),('pending','pending AND NOT deleted'),('deleted','deleted')]}
    if op == 'stats':
        return dict(stats=report(db, now), counts=dict(posts=len(payload['articles']), comments=counts['all']))
    if op != 'admin':
        raise ValueError()
    if action == 'articles':
        return {'items': [dict(r) for r in db.execute('SELECT * FROM published')]}
    if action == 'list':
        clause = {'all':'NOT deleted','pending':'pending AND NOT deleted','deleted':'deleted'}[data['filter']]
        page = data['page']
        if type(page) is not int or not 1 <= page <= 1000000:
            raise ValueError()
        query = base+'WHERE '+clause+' AND (?="" OR page_key=?) AND instr(lower(nick||char(10)||content),lower(?))'
        args = (data['article'],data['article'],data['q'][:200])
        total = db.execute('SELECT count(*)'+query,args).fetchone()[0]
        items = db.execute('SELECT comments.*'+query+' ORDER BY pinned DESC,id DESC LIMIT 20 OFFSET ?',
                           (*args, (page-1)*20))
        return dict(items=[dict(r) for r in items],total=total,counts=counts)
    change = {'delete':'deleted=1,pinned=0','restore':'deleted=0','approve':'pending=0',
              'pin':'pinned=1' if data.get('value') else 'pinned=0'}[action]
    if type(data['id']) is not int or (action=='pin' and type(data.get('value')) is not bool):
        raise ValueError()
    sql = 'UPDATE comments SET '+change+' WHERE id=? AND deleted=? AND page_key IN (SELECT key FROM published)'
    if action=='pin':
        sql+=' AND NOT pending'
    return {'ok': db.execute(sql,(data['id'],action=='restore')).rowcount==1}


if __name__ == '__main__':
    root = Path(os.environ.get('TRAYAS_DATA_DIR') or Path.home()/'.trayas-blog').resolve()
    if root.is_relative_to(Path.cwd().resolve()):
        sys.exit(2)
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    with sqlite3.connect(root/'dashboard.sqlite3',timeout=5) as conn:
        print(json.dumps(request(conn,json.load(sys.stdin),dt.datetime.now(ZONE))))
