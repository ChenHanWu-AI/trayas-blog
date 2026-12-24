import { article, post, tr } from './g2';

export function gate(selection: string, age: number, recent: string) {
  const fresh = !!selection && age < 30;
  const scene = article
    ? fresh ? (recent === 'chat' ? 'both' : 'sel')
      : recent === 'search' ? 'find' : recent === 'nav' ? 'nav' : recent ? 'chat' : 'read'
    : recent ? (recent === 'search' ? 'search' : 'menu') : 'idle';
  function threshold(text: string) {
    const q = text.replace(/[\s，。！？,.!?]/g,'');
    if (fresh) {
      if (/^(?:那|所以|可是|但是|嗯)?(?:为啥|为什么|怎么)(?:还|又|非|必须|一定)?(?:要|得|需要|会|是)?(?:这样|这么|这样做|这么做|这么写|这样写|这么说|这样说)(?:呢|啊|呀|吗)?$/.test(q)) return 0;
      return age < 5 ? .05 : age < 15 ? .15 : .30;
    }
    if (recent) return .30;
    if (article) return .50;
    if (/^(?:请|请帮我|帮我|麻烦你|给我)?(?:打开|进入|前往|切到|回到|跳到)(?:一下)?(?:本站|网站|博客|站内)?(?:的)?(?:首页|主页|关于页|系列目录|系列页|解决方案页|解决方案目录|栏目页|归档页|标签页)(?:吧|啊|好吗)?$/.test(q)) return .10;
    if (/^(?:这|这个|咱们|你们)?(?:网站|博客|本站)(?:都)?有(?:哪些|啥|哪几个|什么)(?:栏目|系列|解决方案)(?:啊|呢|呀|吗)?$/.test(q)) return .70;
    return .85;
  }
  return {selection,scene,threshold};
}

export async function listen(signal: AbortSignal, context: () => ReturnType<typeof gate>,
  submit: (text: string, selected: string, score: number, threshold: number) => Promise<void>,
  status: (msg: string) => void) {
  const audio = new AudioContext({sampleRate:16000});
  let stream: MediaStream | undefined;
  const stop = () => {
    stream?.getTracks().forEach(track => track.stop());
    if (audio.state !== 'closed') void audio.close();
  };
  signal.addEventListener('abort',stop,{once:true});
  try {
    await audio.resume();
    stream = await navigator.mediaDevices.getUserMedia({audio:{noiseSuppression:true,echoCancellation:true}});
    signal.throwIfAborted();
    const source = audio.createMediaStreamSource(stream);
    const processor = audio.createScriptProcessor(1024,1,1);
    const ready = tr('正在听，停顿一秒后提交','Listening · pause to submit');
    let frames: Float32Array[] = [], speech = 0, quiet = 0, busy = false;
    let decision = context();
    stream.getAudioTracks()[0].onended = () => { stop(); status(tr('收音已中断','Microphone disconnected')); };
    processor.onaudioprocess = async event => {
      if (busy || signal.aborted) return;
      const a = event.inputBuffer.getChannelData(0).slice();
      const loud = a.reduce((s,x) => s+x*x,0) / a.length > .012 ** 2;
      frames.push(a);
      if (loud) {
        if (!speech) decision = context();
        speech++;
        quiet = 0;
      } else if (!speech) {
        if (frames.length > 5) frames.shift();
        return;
      } else quiet++;
      if (quiet < 14 && frames.length < 310) return;
      const chunks = frames;
      const valid = speech >= 3;
      frames = []; quiet = speech = 0;
      if (!valid) return;
      busy = true;
      try {
        status(tr('正在本地转写…','Transcribing locally…'));
        const pcm = new Float32Array(chunks.length * 1024);
        chunks.forEach((chunk,i) => pcm.set(chunk,i * 1024));
        const x = await post('voice',pcm.buffer,signal,decision.scene);
        signal.throwIfAborted();
        if (x.filtered) status(ready);
        else await submit(x.text,decision.selection,x.score,decision.threshold(x.text));
      } catch (error) {
        if (!signal.aborted) status(String(error));
      } finally {
        busy = false;
      }
    };
    source.connect(processor);
    processor.connect(audio.destination);
    status(ready);
  } catch (e) {
    stop();
    throw e;
  }
}
