import { article, tr } from './page';
import type { Quote } from './selection';
import { post } from './transport';

// Explicit address while listening. Do not infer an operation from vocabulary.
export function addressed(text: string) {
  return /^(?:(?:你好|hey|hi)[\s,，、]*)?(?:echo|艾可)(?=[\s,，、:：。！？!?]|[\u3400-\u9fff])[\s,，、:：。！？!?]*[\p{L}\p{N}]/iu.test(
    text.trim(),
  );
}

export function gate(selection: string, age: number, recent: string, quote?: Quote) {
  const fresh = !!selection && age < 30;
  const scene = article
    ? fresh
      ? recent === 'chat'
        ? 'both'
        : 'sel'
      : recent === 'search'
        ? 'find'
        : recent === 'nav'
          ? 'nav'
          : recent
            ? 'chat'
            : 'read'
    : recent
      ? recent === 'search'
        ? 'search'
        : 'menu'
      : 'idle';
  function threshold(text: string) {
    if (addressed(text)) return 0;
    const q = text.replace(/[\s，。！？,.!?]/g, '');
    if (fresh) {
      if (
        /^(?:那|所以|可是|但是|嗯)?(?:为啥|为什么|怎么)(?:还|又|非|必须|一定)?(?:要|得|需要|会|是)?(?:这样|这么|这样做|这么做|这么写|这样写|这么说|这样说)(?:呢|啊|呀|吗)?$/.test(
          q,
        )
      )
        return 0;
      return age < 5 ? 0.05 : age < 15 ? 0.15 : 0.3;
    }
    if (recent) return 0.3;
    if (article) return 0.5;
    if (
      /^(?:请|请帮我|帮我|麻烦你|给我)?(?:打开|进入|前往|切到|回到|跳到)(?:一下)?(?:本站|网站|博客|站内)?(?:的)?(?:首页|主页|关于页|系列目录|系列页|解决方案页|解决方案目录|栏目页|归档页|标签页)(?:吧|啊|好吗)?$/.test(
        q,
      )
    )
      return 0.1;
    if (
      /^(?:这|这个|咱们|你们)?(?:网站|博客|本站)(?:都)?有(?:哪些|啥|哪几个|什么)(?:栏目|系列|解决方案)(?:啊|呢|呀|吗)?$/.test(
        q,
      )
    )
      return 0.7;
    return 0.85;
  }
  return { selection, scene, threshold, quote };
}

export async function listen(
  signal: AbortSignal,
  context: () => ReturnType<typeof gate>,
  submit: (text: string, selected: string, score: number, threshold: number, quote?: Quote) => Promise<void>,
  status: (msg: string) => void,
  disconnect: () => void,
) {
  const audio = new AudioContext({ sampleRate: 16000 });
  let stream: MediaStream | undefined;
  const stop = () => {
    stream?.getTracks().forEach((track) => track.stop());
    if (audio.state !== 'closed') void audio.close();
  };
  signal.addEventListener('abort', stop, { once: true });
  try {
    const starting = audio.resume();
    void starting.catch(() => {});
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { noiseSuppression: true, echoCancellation: true },
    });
    signal.throwIfAborted();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        starting,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(Error('Audio suspended')), 1800);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
    signal.throwIfAborted();
    if (audio.state !== 'running') throw Error('Audio unavailable');
    const source = audio.createMediaStreamSource(stream);
    const processor = audio.createScriptProcessor(1024, 1, 1);
    const ready = tr('正在听，停顿一秒后提交', 'Listening · pause to submit');
    let frames: Float32Array[] = [],
      speech = 0,
      quiet = 0;
    let decision = context();
    stream.getAudioTracks()[0].onended = () => {
      if (!signal.aborted) disconnect();
    };
    type Clip = { chunks: Float32Array[]; decision: ReturnType<typeof gate> };
    const clips: Clip[] = [];
    let transcribing = false;
    signal.addEventListener(
      'abort',
      () => {
        clips.length = frames.length = 0;
      },
      { once: true },
    );
    async function drain() {
      if (transcribing) return;
      transcribing = true;
      try {
        while (clips.length && !signal.aborted) {
          const { chunks, decision } = clips.shift()!;
          try {
            status(tr('正在本地转写…', 'Transcribing locally…'));
            const pcm = new Float32Array(chunks.length * 1024);
            chunks.forEach((chunk, i) => pcm.set(chunk, i * 1024));
            const timeout = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
            const x = await post('voice', pcm.buffer, timeout, decision.scene);
            signal.throwIfAborted();
            if (!x.filtered)
              await submit(x.text, decision.selection, x.score, decision.threshold(x.text), decision.quote);
            if (!signal.aborted) status(ready);
          } catch {
            if (!signal.aborted) status(tr('本句转写失败，仍在听', 'Transcription failed · still listening'));
          }
        }
      } finally {
        transcribing = false;
      }
    }
    processor.onaudioprocess = (event) => {
      if (signal.aborted) return;
      const a = event.inputBuffer.getChannelData(0).slice();
      const loud = a.reduce((s, x) => s + x * x, 0) / a.length > 0.012 ** 2;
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
      frames = [];
      quiet = speech = 0;
      if (!valid) return;
      if (clips.length >= 2) {
        status(tr('转写繁忙，请稍后重说', 'Transcription busy · please repeat'));
        return;
      }
      clips.push({ chunks, decision });
      void drain();
    };
    source.connect(processor);
    processor.connect(audio.destination);
    status(ready);
  } catch (e) {
    stop();
    throw e;
  }
}
