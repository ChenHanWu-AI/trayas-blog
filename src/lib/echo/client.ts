import { agent } from './agent';
import { lang, tr } from './page';
import { newTrace } from './run';
import { type Quote, sameAnchor, selectedQuote } from './selection';
import { post } from './transport';
import { addressed, gate, listen } from './voice';
import './local.css';
import { pageMemory } from './context';
import { notifyView } from './run-facts';

// The DOM is a replaceable view. Never use its labels to decide what happened.
function presentation(root: HTMLElement) {
  const labels = {
    ready: tr('可临时编辑', 'Local edits available'),
    unused: tr('本句已授权，未调用编辑', 'Editing enabled · no edit called'),
    ordinary: tr('本句未识别到 Echo，未授权编辑', 'No Echo prefix detected · editing off'),
    resumed: tr('跨页后编辑授权已结束', 'Page changed · editing off'),
    applied: tr('已临时编辑', 'Local edit applied'),
    restored: tr('已撤销', 'Edit undone'),
    partial: tr('仅部分生效', 'Partially applied'),
    rejected: tr('编辑未应用', 'Edit not applied'),
  };
  type State = keyof typeof labels;
  let state: State = 'ready',
    receipt = '',
    text = '',
    path: string | undefined;
  const slots = 'output, .echo-edit-state, .echo-receipt';
  function paint(node: HTMLElement) {
    if (node.matches('output')) {
      node.textContent = text;
      if (path) {
        const link = document.createElement('a');
        link.href = path;
        link.textContent = tr('打开 ', 'Open ') + path;
        node.append(document.createElement('br'), link);
      }
    } else if (node.matches('.echo-edit-state')) {
      node.dataset.state = state;
      node.textContent = ' · ' + labels[state];
    } else node.textContent = receipt;
  }
  function render(selector: string) {
    const node = root.querySelector<HTMLElement>(selector);
    if (node) notifyView(paint, node);
  }
  // Watch only the local assistant. Replacing a slot never restarts a request.
  new MutationObserver((changes) => {
    for (const change of changes)
      for (const node of change.addedNodes) {
        if (!(node instanceof HTMLElement) || !root.contains(node)) continue;
        if (node.matches(slots)) notifyView(paint, node);
        else node.querySelectorAll<HTMLElement>(slots).forEach((part) => notifyView(paint, part));
      }
  }).observe(root, { childList: true, subtree: true });
  function setState(next: State) {
    state = next;
    render('.echo-edit-state');
  }
  function setReceipt(value: string) {
    receipt = value;
    render('.echo-receipt');
  }
  return {
    get state() {
      return state;
    },
    setState,
    clearReceipt: () => setReceipt(''),
    edit(next: 'applied' | 'restored' | 'rejected') {
      if (next === 'restored') setReceipt('');
      setState(next === 'rejected' && (state === 'applied' || state === 'restored') ? 'partial' : next);
    },
    appendReceipt(value: string) {
      setReceipt([receipt, value].filter(Boolean).join(' · '));
    },
    show(value: string, continuePath?: string) {
      text = value;
      path = continuePath;
      render('output');
    },
  };
}

// Presentation only. Never derive edit permissions or tool calls from assistant prose.
function claimsEdit(answer: string) {
  const text = answer.trim().replace(/^Echo[，,：:\s]+/iu, '');
  if (
    /^(?:我)?已(?:经)?(?:为你|帮你)?(?:撤销|恢复|还原|去掉|(?:把|将).{1,160}(?:改成|改为|调到|设为|换成|加粗)|加粗|修改|调整|改成|换成)/u.test(
      text,
    )
  )
    return true;
  return /^(?:(?:我)?已(?:经)?(?:为你|帮你)?(?:把|将)?[^。！？\n]{0,32}(?:字号|字体|颜色|文字|背景|段落|正文|页面|样式|行高)[^。！？\n]{0,12}(?:改|调|设|换|放大|缩小|加粗|替换)|I(?: have|'ve)? (?:changed|set|updated|adjusted) (?:your |the )?(?:font|background|paragraph|text|page style)\b)/iu.test(
    text,
  );
}

export async function mount(search: (query: string) => Promise<unknown>, close: () => void) {
  let leaving = false,
    resumeMic = false,
    allowResume = !document.hidden;
  const actions = document.createElement('div');
  actions.className = 'echo-restore';
  actions.hidden = true;
  const root = document.createElement('aside');
  const display = presentation(root);
  const { show, setState: setEditState } = display;
  const echo = agent(
    search,
    close,
    () => {
      leaving = true;
      return !document.hidden && (!!audio || resumeMic);
    },
    (listening) => {
      resumeMic = listening && allowResume && !document.hidden;
    },
    (count) => {
      actions.hidden = count === 0;
      turnButton.hidden = !echo.multiBatch();
    },
    () => readingQuote,
    () => lastQuote,
    display.edit,
    display.appendReceipt,
  );
  root.id = 'echo-local';
  root.setAttribute('aria-label', 'Trayas Echo');
  root.innerHTML = `
    <section hidden>
      <header><strong>Echo</strong><small>LOCAL</small><button type="button" aria-label="${tr('关闭', 'Close')}">×</button></header>
      <div class="echo-mode"></div>
      <div id="echo-listen" role="status"></div>
      <div class="echo-quote" hidden></div>
      <output aria-live="polite"></output>
      <form hidden>
        <input maxlength="500" autocomplete="off" aria-label="Echo" placeholder="${tr('问这段，或让我操作…', 'Ask or navigate…')}">
        <button>${tr('发送', 'Send')}</button>
      </form>
      <div class="echo-demos">
        <button data-demo="search">${tr('搜索并打开 Harness', 'Find & open Harness')}</button>
        <button data-demo="${lang === 'zh' ? 'en' : 'zh'}">${tr('标签页 → English', 'Tags → 中文')}</button>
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
  const facts = document.createElement('small');
  facts.className = 'echo-receipt';
  facts.setAttribute('role', 'status');
  output.after(facts, actions);
  const turnButton = document.createElement('button');
  for (const all of [false, 'turn', true] as const) {
    const button = all === 'turn' ? turnButton : document.createElement('button');
    button.type = 'button';
    button.textContent =
      all === 'turn'
        ? tr('撤回本轮', 'Undo turn')
        : all
          ? tr('恢复本页', 'Restore page')
          : tr('撤销一步', 'Undo');
    button.onclick = () => {
      task?.abort();
      queue.length = 0;
      echo.restore(all);
      display.clearReceipt();
      setEditState('restored');
      memory.changeFocus();
      last = 0;
      task = undefined;
      capture();
      show(button.textContent!);
      indicate();
    };
    actions.append(button);
  }
  const micInfo = root.querySelector<HTMLElement>('#echo-listen')!;
  let readingQuote: Quote | undefined;
  let lastQuote: Quote | undefined;
  const queue: { text: string; selection: string; quote?: Quote; time: number; canEdit: boolean }[] = [];
  let micState = '';
  function indicate(msg = micState) {
    micState = msg;
    micInfo.textContent =
      audio && task
        ? tr('执行中 · 仍在听', 'Working · listening') +
          (queue.length ? tr(' · 排队 ', ' · queued ') + queue.length : '')
        : msg + (audio && status.model ? tr(' · 改页面请先说 Echo', ' · Say Echo before each edit') : '');
  }
  const info = root.querySelector('.echo-mode')!;
  const editState = document.createElement('span');
  editState.className = 'echo-edit-state';
  const quote = root.querySelector<HTMLElement>('.echo-quote')!;
  const form = root.querySelector('form')!;
  const input = form.querySelector('input')!;
  const demos = root.querySelector<HTMLElement>('.echo-demos')!;
  const memory = pageMemory();
  let last = 0,
    selected = '',
    selectedAt = 0,
    prior = '';
  let audio: AbortController | undefined;
  let task: AbortController | undefined;
  let status: { voice: boolean; model: boolean; provider?: string } = { voice: false, model: false };
  // Readers should know which service receives their question.
  const providerName = (provider?: string) =>
    provider === 'openai'
      ? 'OpenAI'
      : provider === 'compatible'
        ? tr('自定义模型', 'Custom model')
        : 'DeepSeek';
  const refreshStatus = () =>
    post('status', '', AbortSignal.timeout(4000))
      .then((x) => {
        status = x;
        form.hidden = !x.model;
        micInfo.title = tr(
          '正在听时，以“Echo，”开头可直接向模型提问',
          'While listening, start with “Echo,” to address the model directly',
        );
        demos.hidden = !!x.model;
        info.textContent = [
          x.voice ? tr('本地语音 · R4', 'Local voice · R4') : tr('文字模式', 'Text only'),
          x.model ? providerName(x.provider) : tr('无云端 · 固定步骤试跑', 'Offline · preset actions'),
        ].join('  /  ');
        if (x.model) {
          info.append(editState);
        }
      })
      .catch(() => {
        info.textContent = tr('本地服务未连接 · 固定步骤试跑', 'Local service offline · preset actions');
      });
  let ready = refreshStatus();
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel('trayas-echo-config');
    channel.onmessage = (event) => {
      if (event.data !== 'refresh') return;
      // Never turn an existing offline recording into a cloud session.
      stop();
      status = { voice: false, model: false };
      ready = refreshStatus();
    };
  }
  function capture() {
    const previous = readingQuote;
    const next = selectedQuote();
    readingQuote =
      previous &&
      next &&
      previous.text === next.text &&
      previous.paragraph === next.paragraph &&
      previous.section === next.section &&
      sameAnchor(previous, next)
        ? previous
        : next;
    const text = readingQuote?.text ?? '';
    if (previous !== readingQuote) {
      if (text) {
        lastQuote = readingQuote;
        memory.changeFocus();
        last = 0;
      }

      selected = text;
      selectedAt = Date.now();
      quote.hidden = !text;
      quote.textContent = text;
    }
  }
  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    if (!form.contains(document.activeElement) || (sel && !sel.isCollapsed && !root.contains(sel.anchorNode)))
      capture();
  });
  toggle.addEventListener('pointerdown', () => {
    if (panel.hidden) capture();
  });
  function context() {
    return gate(
      selected,
      (Date.now() - selectedAt) / 1000,
      Date.now() - last < 60000 ? prior : '',
      readingQuote,
    );
  }
  function open() {
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
  }
  function stopMic() {
    audio?.abort();
    audio = undefined;
    queue.length = 0;
    resumeMic = false;
    indicate('');
    label.textContent = 'Echo';
    toggle.classList.remove('listening');
  }
  function stop() {
    stopMic();
    if (leaving) echo.cancelPending();
    leaving = false;
    memory.clear();
    last = 0;
    task?.abort();
    task = undefined;
    toggle.setAttribute('aria-expanded', 'false');
    panel.hidden = true;
    setEditState('ready');
    display.clearReceipt();
    show('');
    input.value = '';
  }
  async function run(
    question: string,
    selection: string,
    demo = '',
    resume = false,
    snapshot?: Quote,
    source: 'typed' | 'addressed' | 'ordinary' = 'ordinary',
  ) {
    if (task) return;
    const ctrl = (task = new AbortController());
    indicate();
    const trace = newTrace();
    const started = performance.now();
    let outcome = 'completed';
    const expiry = setTimeout(() => ctrl.abort(new DOMException('Deadline', 'TimeoutError')), 45000);
    const micSignal = source === 'addressed' ? audio?.signal : undefined;
    const canEdit = source === 'typed' || !!micSignal;
    const signal = micSignal ? AbortSignal.any([ctrl.signal, micSignal]) : ctrl.signal;
    open();
    setEditState('ready');
    display.clearReceipt();
    show(tr('处理中…', 'Working…'));
    try {
      const result = resume
        ? await echo.resume(ctrl.signal, trace)
        : await echo.start(
            question,
            selection,
            memory,
            signal,
            canEdit,
            demo,
            snapshot,
            source === 'ordinary',
            trace,
          );
      if (!result || signal.aborted) {
        outcome = signal.aborted ? 'stopped' : 'handoff';
        return;
      }
      if (trace.unverified) outcome = 'failed';
      if (display.state === 'ready') {
        setEditState(resume ? 'resumed' : canEdit ? 'unused' : 'ordinary');
        if (result.answer && claimsEdit(result.answer)) {
          show(
            canEdit
              ? tr(
                  '本轮没有执行页面编辑，页面样式和正文未由 Echo 修改。',
                  'Echo made no changes to the text or styles this turn.',
                )
              : tr(
                  '未编辑。请以 Echo 开头重说，或输入文字。',
                  'No edit made. Start with Echo or type the change.',
                ),
          );
          return;
        }
      }
      if (display.state === 'partial') {
        show(tr('后续修改失败，已执行的操作仍然生效。', 'A later edit failed. Earlier actions still stand.'));
        return;
      }
      show(
        result.answer || tr('已忽略', 'Ignored'),
        'continuePath' in result && typeof result.continuePath === 'string' ? result.continuePath : undefined,
      );
      if (
        result.answer &&
        !demo &&
        (!selection ||
          snapshot === readingQuote ||
          (!readingQuote && snapshot === lastQuote && display.state === 'applied'))
      ) {
        const state = display.state;
        if (state === 'restored') memory.changeFocus();
        if (!trace.unverified && state !== 'rejected')
          memory.remember(
            result.question,
            result.answer,
            state === 'applied' || state === 'restored' ? state : undefined,
          );
        prior = !document.getElementById('search-modal')?.hidden ? 'search' : 'chat';
        last = Date.now();
      }
    } catch (e) {
      outcome =
        signal.aborted || (e instanceof DOMException && e.name === 'TimeoutError')
          ? task === ctrl && !micSignal?.aborted
            ? 'deadline'
            : 'stopped'
          : 'failed';
      if (task === ctrl) {
        leaving = false;
        echo.cancelPending();
      }
      // A verified effect survives loss of the final reply. Never replay an uncertain write.
      if (task === ctrl && trace.confirmed) {
        if (display.state === 'restored') memory.changeFocus();
        if (resume && display.state === 'ready') setEditState('resumed');
        show(
          trace.confirmed +
            tr('。后续回复中断，其余步骤未确认。', '. Reply interrupted. Remaining steps unconfirmed.'),
        );
      } else if (task === ctrl)
        show(
          micSignal?.aborted
            ? tr('收音中断，已停止。', 'Listening interrupted. Stopped.')
            : outcome === 'deadline'
              ? tr('操作超时，结果未确认。', 'Timed out. Outcome unconfirmed.')
              : String(e),
        );
    } finally {
      clearTimeout(expiry);
      console.debug('Echo', trace.id, trace.stage, outcome, Math.round(performance.now() - started));
      if (task === ctrl) {
        task = undefined;
        indicate();
        if (!leaving && audio && !document.hidden) {
          const next = queue.shift();
          if (next && Date.now() - next.time <= 30000)
            void run(
              next.text,
              next.selection,
              '',
              false,
              next.quote,
              next.canEdit ? 'addressed' : 'ordinary',
            );
          else if (next) {
            queue.length = 0;
            show(tr('等待过久，请重说。', 'Queue expired. Please repeat.'));
          }
        }
      }
    }
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    const q = input.value.trim();
    if (q && !task) {
      input.value = '';
      void run(q, selected, '', false, readingQuote, 'typed');
    }
  };
  demos.querySelectorAll('button').forEach(
    (b) =>
      (b.onclick = () => {
        stopMic();
        void run(b.textContent!, '', b.dataset.demo);
      }),
  );
  root.querySelector('header button')!.addEventListener('click', stop);
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      stop();
      toggle.focus();
    }
  });
  toggle.title = tr('打开 Echo 并开启本地收音', 'Open Echo and enable the local microphone');
  async function startMic(auto = false) {
    if (!allowResume || panel.hidden || document.hidden || !status.voice || audio || leaving) return;
    const ctrl = (audio = new AbortController());
    label.textContent = tr('停止', 'Stop');
    toggle.classList.add('listening');
    indicate(tr('正在连接麦克风…', 'Connecting microphone…'));
    const interrupted = () => {
      if (audio !== ctrl) return;
      stopMic();
      indicate(tr('收音中断，点 Echo 继续', 'Tap Echo to resume listening'));
    };
    try {
      if (auto) {
        const permission = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        if (audio !== ctrl) return;
        if (permission.state !== 'granted') return interrupted();
      }
      await listen(
        ctrl.signal,
        context,
        async (text, selection, p, threshold, snapshot) => {
          if (audio !== ctrl || leaving || document.hidden) return;
          if (/^(?:请)?(?:停止监听|关闭麦克风|停止收音|stop listening)[。.!！]?$/i.test(text.trim())) {
            stop();
            return;
          }
          if (p >= threshold && status.model) {
            const canEdit = addressed(text);
            if (!task) void run(text, selection, '', false, snapshot, canEdit ? 'addressed' : 'ordinary');
            else if (queue.length < 2)
              queue.push({ text, selection, quote: snapshot, time: Date.now(), canEdit });
            else show(tr('队列已满，请稍后重说。', 'Queue full. Please repeat later.'));
          } else if (!task)
            show(
              text +
                '\nR4 ' +
                (p * 100).toFixed(1) +
                '% / ' +
                tr('阈值 ', 'threshold ') +
                Math.round(threshold * 100) +
                '% · ' +
                (p >= threshold ? tr('放行，未连接模型', 'Accepted, model offline') : tr('忽略', 'Ignored')),
            );
        },
        (msg) => {
          if (audio === ctrl) indicate(msg);
        },
        interrupted,
      );
    } catch {
      interrupted();
    }
  }
  toggle.onclick = async () => {
    if (audio || task || (!panel.hidden && !status.voice)) {
      stop();
      return;
    }
    allowResume = true;
    open();
    await ready;
    await startMic();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) allowResume = false;
    if (document.hidden && (audio || resumeMic)) {
      stopMic();
      indicate(tr('已暂停，点 Echo 继续', 'Paused · tap Echo to resume'));
    }
  });
  window.addEventListener('pagehide', () => {
    if (!leaving) stop();
    else {
      stopMic();
      task?.abort();
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    }
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) stop();
  });
  if (echo.pending()) {
    await run('', '', '', true);
    await ready;
    if (resumeMic && !leaving && !panel.hidden && !document.hidden) {
      resumeMic = false;
      if (status.model && status.voice) await startMic(true);
      else indicate(tr('语音服务未就绪，点 Echo 重试', 'Voice unavailable · tap Echo to retry'));
    }
  }
}
