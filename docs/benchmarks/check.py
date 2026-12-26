"""Recount published outcomes without API calls. Python 3.10+."""
import csv
from pathlib import Path
from statistics import median

def read(name):
    with Path(__file__).with_name(name + '.csv').open(encoding='utf-8-sig', newline='') as f:
        return list(csv.reader(f))[1:]

runs = read('runs')
assert len(runs) == len({tuple(r[:3]) for r in runs}) == 320
assert sum(int(r[8]) for r in runs) == 679
first = {(r[1], r[0]): r for r in runs if r[2] == '1'}
def passed(r):
    return r[6] == 'True'

for v, group, n, count, *_ in read('summary'):
    selected = [r for (ver, _), r in first.items() if v == ver and
                (group == '全部' or group == r[3] or group == '公共' and r[5] == 'True'
                 or group == '留出' and r[4] == 'True')]
    assert (len(selected), sum(map(passed, selected))) == (int(n), int(count)), (v, group)
    if v == 'New':
        print(group, count, '/', n, 'median', round(median(float(r[9]) for r in selected), 2))
for v, group, *expected in read('pairs'):
    pairs = [(passed(r), passed(first['New', i])) for (ver, i), r in first.items()
             if ver == v and (group == '全部' or (group == '公共') == (r[5] == 'True'))]
    a,b = zip(*pairs)
    assert [len(a),sum(a),sum(b),pairs.count((True,False)),pairs.count((False,True))] == list(map(int,expected))
print('Verified all category and paired totals')
