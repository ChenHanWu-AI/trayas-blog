from urllib.parse import quote
from hotwords import merge_hints

assert merge_hints('ABC',quote('abc,机器人,Robotics')) == 'ABC,机器人,Robotics'
assert merge_hints('ABC',None) == 'ABC'
assert merge_hints('ABC',quote('a'*65+',主题')) == 'ABC,主题'
assert merge_hints('ABC',quote('https://example.org,主题')) == 'ABC,主题'
assert len(merge_hints('ABC',quote(','.join(str(i)*5 for i in range(42))))) <= 240
print('Dynamic vocabulary OK')
