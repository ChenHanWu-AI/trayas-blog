import { agent, lang, post, selectedText, tr } from './g2';
import { gate, listen } from './voice';
import './local.css';

export async function mount(search: (query:string) => Promise<unknown>, close: () => void) {
  const echo = agent(search,close);
  const root = document.createElement('aside');
  root.id = 'echo-local';
  root.setAttribute('aria-label','Trayas Echo');
  root.innerHTML = `
    <section hidden>
      <header><strong>Echo</strong><small>G2 · LOCAL</small><button type="button" aria-label="${tr('关闭','Close')}">×</button></header>
      <div class="echo-mode"></div>
      <div class="echo-quote" hidden></div>
      <output aria-live="polite"></output>
      <form hidden>
        <input maxlength="500" autocomplete="off" aria-label="Echo" placeholder="${tr('问这段，或让我操作…','Ask or navigate…')}">
        <button>${tr('发送','Send')}</button>
      </form>
      <div class="echo-demos">
        <button data-demo="search">${tr('搜索并打开 Harness','Find & open Harness')}</button>
        <button data-demo="${lang === 'zh' ? 'en' : 'zh'}">${tr('标签页 → English','Tags → 中文')}</button>
      </div>
    </section>
    <button class="echo-toggle" aria-expanded="false">
      <svg width="18" height="18" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 8v4M6 4v12M10 2v16M14 6v8M18 8v4"/></svg>
      <span>Echo</span>
    </button>`;
  document.body.append(root);
  const toggle = root.querySelector<HTMLButtonElement>('.echo-toggle')!;
  const label = toggle.querySelector('span')!;
  const panel = root.querySelector('section')!;
  const output = root.querySelector('output')!;
  const info = root.querySelector('.echo-mode')!;
  const quote = root.querySelector<HTMLElement>('.echo-quote')!;
  const form = root.querySelector('form')!;
  const input = form.querySelector('input')!;
  const demos = root.querySelector<HTMLElement>('.echo-demos')!;
  const show = (text:string) => { output.textContent = text; };
  const history: {text:string;answer:string}[] = [];
  let last = 0, selected = '', selectedAt = 0, prior = '';
  let audio: AbortController | undefined;
  let task: AbortController | undefined;
  let status = {voice:false, model:false};
  const refreshStatus = () => post('status','',AbortSignal.timeout(4000)).then(x => {
    status = x;
    form.hidden = !x.model;
    demos.hidden = !!x.model;
    info.textContent = [
      x.voice ? 'SenseVoice · R4' : tr('文字模式','Text only'),
      x.model ? 'DeepSeek' : tr('无云端 · 固定步骤试跑','Offline · preset actions')
    ].join('  /  ');
  }).catch(() => { info.textContent = tr('本地服务未连接 · 固定步骤试跑','Local service offline · preset actions'); });
  let ready = refreshStatus();
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel('trayas-echo-config');
    channel.onmessage = event => {
      if (event.data !== 'refresh') return;
      // Never turn an existing offline recording into a cloud session.
      stop();
      status = {voice:false, model:false};
      ready = refreshStatus();
    };
  }
  function capture() {
    const text = selectedText();
    if (text && text !== selected) { history.length = 0; last = 0; }
    if (text !== selected) {
      selected = text; selectedAt = Date.now();
      quote.hidden = !text;
      quote.textContent = text;
    }
  }
  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    if (!root.contains(document.activeElement) ||
        (sel && !sel.isCollapsed && !root.contains(sel.anchorNode))) capture();
  });
  toggle.addEventListener('pointerdown', () => { if (panel.hidden) capture(); });
  function context() {
    return gate(selected,(Date.now()-selectedAt)/1000,Date.now()-last < 60000 ? prior : '');
  }
  function open() {
    panel.hidden = false;
    toggle.setAttribute('aria-expanded','true');
  }
  function stopMic() {
    audio?.abort();
    audio = undefined;
    label.textContent = 'Echo';
    toggle.classList.remove('listening');
  }
  function stop() {
    stopMic();
    history.length = 0;
    last = 0;
    task?.abort();
    task = undefined;
    toggle.setAttribute('aria-expanded','false');
    panel.hidden = true;
    show('');
    input.value = '';
  }
  async function run(question: string, selection: string, demo = '', resume = false) {
    if (task) return;
    const ctrl = task = new AbortController();
    const expiry = setTimeout(() => ctrl.abort(),45000);
    if (Date.now()-last > 1800000) history.length = 0;
    open();
    show(tr('处理中…','Working…'));
    try {
      const result = resume ? await echo.resume(ctrl.signal)
        : await echo.start(question,selection,history.slice(-3),ctrl.signal,demo);
      if (!result || ctrl.signal.aborted) return;
      show(result.answer || tr('已忽略','Ignored'));
      if (result.answer && !demo && !resume) {
        history.push({text:question,answer:result.answer.slice(0,500)});
        if (history.length > 3) history.shift();
        prior = !document.getElementById('search-modal')?.hidden ? 'search' : 'chat';
        last = Date.now();
      }
    } catch (e) {
      if (task === ctrl) show(ctrl.signal.aborted ? tr('操作已超时','Timed out') : String(e));
    } finally {
      clearTimeout(expiry);
      if (task === ctrl) task = undefined;
    }
  }
  form.onsubmit = event => {
    event.preventDefault();
    const q = input.value.trim();
    if (q && !task) { input.value = ''; void run(q,selected); }
  };
  demos.querySelectorAll('button').forEach(b => b.onclick = () => {
    stopMic();
    void run(b.textContent!, '', b.dataset.demo);
  });
  root.querySelector('header button')!.addEventListener('click',stop);
  root.addEventListener('keydown',e => { if (e.key === 'Escape') {stop();toggle.focus();} });
  toggle.title = tr('打开 Echo 并开启本地收音','Open Echo and enable the local microphone');
  toggle.onclick = async () => {
    if (audio || task) {stop(); return;}
    if (!panel.hidden && !status.voice) {stop(); return;}
    open();
    await ready;
    if (panel.hidden || !status.voice || audio) return;
    const ctrl = audio = new AbortController();
    label.textContent = tr('停止','Stop');
    toggle.classList.add('listening');
    try {
      await listen(ctrl.signal,context,async (text,selection,p,threshold) => {
        if (task) return;
        const pass = p >= threshold;
        if (pass && status.model) await run(text,selection);
        else show(text + '\nR4 ' + (p*100).toFixed(1) + '% / ' + tr('阈值 ','threshold ') + Math.round(threshold*100) + '% · ' +
          (pass ? tr('放行，未连接模型','Accepted, model offline') : tr('忽略','Ignored')));
      },show);
    } catch {
      if (audio === ctrl) {stopMic();show(tr('收音不可用，请检查麦克风权限。','Check microphone permission.'));}
    }
  };
  window.addEventListener('pagehide',stop);
  if (echo.pending()) await run('','','',true);
}
