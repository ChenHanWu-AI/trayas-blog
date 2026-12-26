import tempfile,sys,wave
from pathlib import Path
import server
root=Path(__file__).resolve().parents[3]
with tempfile.TemporaryDirectory() as tmp:
 v=server.Vocabulary(True,Path(tmp)/'state.json')
 f=server.load_voice(root/'Echo-ASR',root/'echo-training-r4/pro-trained',v)
 import numpy as np
 with wave.open(str(root/'echo-training-r4/ops-audio/0.wav')) as r:
  audio=(np.frombuffer(r.readframes(r.getnframes()),dtype='<i2').astype('float32')/32768).tobytes()
 for flag in (True,False,True):
  v.save(flag,'Claude Code,关于页,系列目录')
  assert server.Vocabulary(True,v.path).read()==v.read()
  assert v.available
  x=f(audio,'read')
  assert x['text'] and 0<=x['score']<=1
  print('nano' if flag else 'sense',x['text'],round(x['score'],3),flush=True)