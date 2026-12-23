from pathlib import Path
import json,statistics,collections
d=Path(__file__).resolve().parent
def read(name):
 return [json.loads(l) for l in (d/name).read_text(encoding='utf-8-sig').splitlines()]
q=read('questions.jsonl')
r={(x['mode'],x['id']):x for x in read('results.jsonl')}
assert len(q)==1000 and len(r)==1800
errors=[]
for mode in ('two','three'):
 rows=[(x,r[mode,x['id']]) for x in q if (mode,x['id']) in r]
 print(mode,len(rows),collections.Counter((x['label'],y['pred']) for x,y in rows))
 for g in sorted({x['group'] for x,y in rows}):
  sub=[x['label']==y['pred'] for x,y in rows if x['group']==g]
  print(g,sum(sub),len(sub))
 ts=sorted(y['ms'] for x,y in rows)
 print(statistics.median(ts),ts[int(.95*len(ts))-1])
 for x,y in rows:
  if y['pred']!=x['label']:errors.append({**x,**y})
(d/'errors.jsonl').write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in errors),encoding='utf8')
print('errors',len(errors))
for x in errors[:12]:print(x['mode'],x['text'],x['label'],x['pred'])
