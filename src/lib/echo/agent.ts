import type { PageMemory } from './context';
import { demoStep } from './demo';
import { type Correction, withinCorrection } from './edit-correction';
import { createView } from './editor';
import { article, lang, tr } from './page';
import { pageState } from './page-state';
import type { Anchor } from './ranges';
import { editReceipt } from './receipts';
import { createRegistry } from './registry';
import { newTrace, type Pending, type Run, type Trace } from './run';
import {
  type Call,
  decodeReply,
  effects,
  type Mode,
  needsDelivery,
  notifyView,
  permitted,
  policyBytes,
  requestBody,
  withTrace,
} from './run-facts';
import { anchors, type Quote, viewport } from './selection';
import { post } from './transport';

const pendingKey = 'trayas.echo.pending.v3';
const oldPendingKeys = ['trayas.echo.pending.v1', 'trayas.echo.pending.v2'];
export function agent(
  search: (query: string) => Promise<unknown>,
  close: () => void,
  onLeaving: () => boolean,
  onLanding: (listening: boolean) => void,
  onHistory: (count: number) => void,
  currentSelection: () => Quote | undefined,
  lastSelection: () => Quote | undefined,
  onEdit: (state: 'rejected' | 'restored' | 'applied') => void,
  onReceipt: (text: string) => void = () => {},
) {
  function confirm(trace: Trace, receipt: string, edit?: 'restored' | 'applied') {
    trace.confirmed = receipt;
    if (edit) notifyView(onEdit, edit);
    notifyView(onReceipt, receipt);
  }
  const view = createView(article, onHistory);
  let origin: Quote | undefined;
  let focused: Anchor | undefined;
  let hadSelection = false;
  const snapshot = () => view.snapshot(focused, hadSelection);
  const registry = createRegistry(search, close, view, async (args) => {
    const current = currentSelection();
    const lost = !!origin && !current && origin === lastSelection() && window.getSelection()?.isCollapsed;
    if (document.hidden || (origin !== current && !lost))
      return { error: 'Selection changed. Repeat with the intended selection.' };
    return view.edit(args, !!lost);
  });
  const tools = [...registry.keys()];
  const { catalog, current, verifyLanding } = pageState(registry);

  async function observe(run: Run, call: Call, result: any, canEdit = false) {
    const name = call.function.name;
    const effect = effects[name];
    const page = await current();
    const outcome = result.blocked
      ? 'blocked'
      : result.error
        ? 'failed'
        : result.total === 0
          ? 'empty'
          : 'verified';
    run.facts.events.push({ tool: name, outcome, path: page.path });
    console.debug('Echo', run.trace.id + '/' + run.step, 'verify', outcome);
    if (effect !== 'read') run.trace.unverified = !!result.error;
    if (!result.error && effect !== 'read') {
      delete run.facts.failure;
      if (effect === 'navigate' || effect === 'language') {
        run.facts.landing = page.path;
        if (result.path === page.path && result.lang === lang)
          confirm(run.trace, tr('已到达 ', 'Reached ') + page.path);
      } else if (effect === 'search') {
        run.facts.emptySearch = result.total === 0;
        confirm(run.trace, tr('已搜索，结果数 ', 'Search results ') + result.total);
      } else if (effect === 'scroll' && page.sectionTitle) {
        confirm(run.trace, tr('已定位到 ', 'Reached section ') + page.sectionTitle);
      }
    }
    const content = JSON.stringify({
      result,
      current: page,
      view: canEdit && ['edit', 'navigate', 'scroll', 'language'].includes(effect) ? snapshot() : undefined,
    });
    run.messages.push({ role: 'tool', tool_call_id: call.id, content });
  }

  async function request(trace: Trace, step: number | 'compact', body: string, signal: AbortSignal) {
    const id = trace.id + '/' + step;
    trace.stage = 'model';
    const start = performance.now();
    try {
      const result = await post('turn', withTrace(body, id), signal);
      trace.stage = 'decision';
      return result;
    } finally {
      console.debug(
        'Echo',
        id,
        'model',
        signal.aborted ? 'aborted' : trace.stage === 'model' ? 'failed' : 'received',
        Math.round(performance.now() - start),
      );
    }
  }

  // A local argument cannot be carried into a new document by the serialized transcript.
  async function loop(run: Run, signal: AbortSignal, canEdit = false) {
    const revisionBefore = view.revision;
    const pages = (await catalog()).pages;
    const available = canEdit ? tools : tools.filter((name) => name !== 'edit_view');
    let recheckingAccess = false;
    let readError: string | undefined;
    let correction: { scope: Correction; previous: unknown; href: string; reason: string } | undefined;
    const rejected = (reason: string) => {
      run.trace.stage = 'verify';
      run.trace.unverified = true;
      console.debug('Echo', run.trace.id + '/' + run.step, 'verify', 'failed');
      notifyView(onEdit, 'rejected');
      return { question: run.question, answer: tr('本次修改未应用。', 'Edit not applied. ') + reason };
    };
    // Continue on an actual tool call. The deadline survives cross-document navigation.
    while (true) {
      signal.throwIfAborted();
      const last = run.facts.repaired;
      const messages = last
        ? [...run.messages, { role: 'user', content: '根据已有事实回答，说明未完成部分，不要再调用工具。' }]
        : run.messages;
      const before = location.href;
      const body = requestBody(
        run.mode,
        messages,
        last
          ? []
          : correction || recheckingAccess
            ? available.filter((name) => name === 'edit_view')
            : available,
        run.summary,
      );
      if (!body) throw Error(tr('资料过多，请缩小范围。', 'Too much context. Narrow the request.'));
      const reply = run.demo
        ? demoStep(run)
        : await request(run.trace, run.step + 1, body, signal).catch((error) => {
            // No edit receipt in this interrupted turn. An older valid ID cannot stand in for it.
            if (canEdit && (!signal.aborted || signal.reason?.name === 'TimeoutError'))
              view.markUncommitted(revisionBefore);
            throw error;
          });
      signal.throwIfAborted();
      run.step++;
      const decision = decodeReply(reply);
      if (decision.kind === 'invalid') {
        run.trace.unverified = true;
        const reason = tr(
          '模型回复格式无效，未执行此步。',
          'Invalid model response. This step was not executed.',
        );
        if (canEdit && decision.possibleEdit && !last) {
          view.markUncommitted(revisionBefore);
          return rejected(reason);
        }
        return { question: run.question, answer: reason };
      }
      if (decision.kind === 'text') {
        if (correction) return rejected(correction.reason);
        const { answer } = decision;
        // A pending action failure or an empty verdict cannot override a browser observation.
        if (run.facts.failure || readError) {
          run.trace.unverified = true;
          const reason = run.facts.failure?.reason ?? readError;
          return {
            question: run.question,
            answer:
              tr('操作未通过验证，后续步骤未确认。', 'Action unverified. Remaining steps unconfirmed.') +
              (reason ? ' ' + reason : ''),
          };
        }
        if (answer === 'IGNORE' && run.trace.confirmed)
          return { question: run.question, answer: run.trace.confirmed };
        if (answer === 'IGNORE' && !run.allowIgnore)
          return {
            question: run.question,
            answer: tr('没有执行操作，请说明目标。', 'No action taken. Please clarify the target.'),
          };
        // Re-evaluate a contradictory wake-word request only after successful reads.
        // Never give an ordinary utterance access or turn the reply into a command.
        if (
          canEdit &&
          !run.demo &&
          !last &&
          run.facts.events.length &&
          run.facts.events.every(
            (e) => e.outcome === 'verified' && effects[e.tool as keyof typeof effects] === 'read',
          ) &&
          /(?:请|需要|必须|先).{0,16}(?:echo|艾可).{0,10}(?:开头|重说|再说|唤醒)|(?:start|begin|prefix|say).{0,32}\becho\b/i.test(
            answer,
          )
        ) {
          if (recheckingAccess)
            return {
              question: run.question,
              answer: tr(
                '本句已授权，但未执行修改。请确认修改目标和要求。',
                'Editing was enabled, but nothing changed. Please clarify the target and change.',
              ),
            };
          recheckingAccess = true;
          run.mode = { ...run.mode, recheck: true } as Mode;
          continue;
        }
        if (!run.demo && needsDelivery(run.facts, answer)) {
          if (last) throw Error(tr('没有收到可核实的结果。', 'No verifiable result received.'));
          run.facts.repaired = true;
          run.messages.push(
            { role: 'assistant', content: answer || '…' },
            { role: 'user', content: '请直接给出所需内容。资料不足或操作未成功时说明原因，不要只确认完成。' },
          );
          continue;
        }
        return { answer: answer === 'IGNORE' ? '' : answer, question: run.question };
      }
      if (last || location.href !== before)
        throw Error(tr('页面或执行顺序已变，请重新确认。', 'Page or action sequence changed. Please retry.'));
      const { call, args } = decision;
      const { name } = call.function;
      if (recheckingAccess && name !== 'edit_view')
        return rejected(tr('复核时未执行其他操作。', 'No other action allowed during review.'));
      if (name === 'edit_view' && !canEdit)
        return rejected(
          tr(
            '请在当前页用“Echo”开头重说，或输入文字。',
            'Start the edit with “Echo” on this page, or type it.',
          ),
        );
      if (
        correction &&
        (name !== 'edit_view' ||
          before !== correction.href ||
          !withinCorrection(correction.scope, correction.previous, args))
      )
        return rejected(correction.reason);
      const tool = registry.get(name);
      if (!tool) throw Error(tr('此页不支持该操作', 'Unavailable on this page'));
      // Carry only the user request explicitly linked by this navigation, never a past grant.
      if ((name === 'navigate_page' || name === 'open_article') && Object.hasOwn(args, 'continuesPrevious')) {
        if (typeof args.continuesPrevious !== 'boolean') {
          run.trace.unverified = true;
          return {
            question: run.question,
            answer: tr('续接参数无效，未跳转。', 'Invalid continuation flag. Navigation stopped.'),
          };
        }
        const input = JSON.parse(run.messages[0].content!);
        if (args.continuesPrevious === true && !input.selection && !run.priorRequest)
          run.priorRequest = input.history?.at(-1)?.text;
        delete args.continuesPrevious;
      }
      run.messages.push({ role: 'assistant', content: decision.content, tool_calls: [call] });
      // The catalog exposes both the tool key and its exact localized path.
      if (name === 'navigate_page' && typeof args.page === 'string')
        args.page = Object.keys(pages).find((key) => pages[key] === args.page) ?? args.page;
      if (name === 'switch_language') {
        const expected = args.expectedPage;
        delete args.expectedPage;
        if (
          typeof expected !== 'string' ||
          (Object.hasOwn(pages, expected) ? pages[expected] : expected) !== location.pathname
        )
          throw Error(
            tr('目标页面未到达或已变化，已停止切换。', 'The expected page changed. Language switch stopped.'),
          );
      }
      const effect = effects[name];
      // Compare keys only. Values are untrusted JSON and need not support string conversion.
      const signature = JSON.stringify([
        name,
        Object.keys(args)
          .sort()
          .map((key) => [key, args[key]]),
      ]);
      const sig = JSON.stringify([await current(), view.revision, signature]);
      const articleTarget =
        name === 'open_article' ||
        (name === 'navigate_page' &&
          (await catalog()).series.some((s) =>
            s.chapters.some((c) => args.page === c.reader || args.page === c.url),
          ));
      if (!permitted(run.facts, effect, signature, location.href, articleTarget)) {
        await observe(run, call, {
          blocked: true,
          error: '前置操作未验证或没有搜索候选。本次没有执行，请澄清目标或说明未完成的部分。',
        });
        const failedSearch = run.facts.events.some((e) => e.tool === 'open_search' && e.outcome === 'failed');
        if (
          failedSearch &&
          run.facts.failure &&
          name === 'navigate_page' &&
          typeof args.page === 'string' &&
          Object.hasOwn(pages, args.page) &&
          (!run.facts.landing || run.facts.landing === location.pathname)
        ) {
          const url = new URL(pages[args.page], location.origin);
          if (url.origin === location.origin && url.pathname !== location.pathname) {
            close();
            return {
              question: run.question,
              answer: tr(
                '搜索失败，未自动跳转。可单独打开目标页。',
                'Search failed. Open the destination separately if needed.',
              ),
              continuePath: url.pathname,
            };
          }
        }
        return {
          question: run.question,
          answer: tr(
            '前一步未确认或没有搜索结果，已停止后续操作。请重新指定目标。',
            'Previous step unverified or no search results. Stopped. Please specify the target.',
          ),
        };
      }
      if (run.seen.includes(sig)) {
        if (run.seen.indexOf(sig) !== run.seen.lastIndexOf(sig)) run.facts.repaired = true;
        else run.seen.push(sig);
        await observe(run, call, { error: '相同操作已处理，请用已有结果作答。' });
        continue;
      }
      signal.throwIfAborted();
      if (recheckingAccess) run.facts.repaired = true;
      run.trace.stage = 'tool';
      const started = performance.now();
      const result = await tool.execute(args);
      console.debug(
        'Echo',
        run.trace.id + '/' + run.step,
        name,
        result.error ? 'rejected' : 'returned',
        Math.round(performance.now() - started),
      );
      run.trace.stage = 'verify';
      signal.throwIfAborted();
      // A read failure affects delivery, not permission to try a different source.
      readError = effect === 'read' ? result.error : undefined;
      if (effect === 'edit' && result.error) {
        // A rejected undo must not invalidate the real change the user can still undo.
        if (!Object.hasOwn(args, 'undo') || Object.hasOwn(args, 'changes'))
          view.markUncommitted(revisionBefore);
        if (!correction && result.correction) {
          correction = { scope: result.correction, previous: args, href: before, reason: result.error };
          await observe(
            run,
            call,
            {
              ...result,
              hint: '本批已回滚。可按 correction 仅修正一次同一目标同一字段的格式，保留文字、明确数值和原意。不可换属性、改效果或放宽权限，不能满足则停止。',
            },
            canEdit,
          );
          continue;
        }
        return rejected(result.error);
      }
      if (effect === 'edit') {
        const receipt = editReceipt(result.outcomes);
        confirm(
          run.trace,
          result.restored ? tr('已执行撤销', 'Edit undone') : receipt,
          result.restored ? 'restored' : 'applied',
        );
      }
      if (correction) {
        correction = undefined;
        run.facts.repaired = true; // After the one correction only a final answer is allowed.
      }
      if (effect === 'search' && !result.error) {
        const input = document.querySelector<HTMLInputElement>('#search-input');
        const panel = document.querySelector<HTMLElement>('#search-modal');
        if (
          !input ||
          !panel ||
          panel.hidden ||
          typeof args.query !== 'string' ||
          input.value !== args.query.trim() ||
          !Number.isInteger(result.total) ||
          !Array.isArray(result.results)
        )
          throw Error(tr('搜索状态已变化，已停止。', 'Search changed. Stopped.'));
      }
      if (result.error && effect !== 'read') {
        const transient =
          result.error === 'Search unavailable' ||
          result.error === 'Tool unavailable. Reload the page and try again.';
        run.facts.failure = {
          signature,
          reason: result.error,
          href: before,
          retryable: transient && !run.facts.failure && location.href === before,
        };
      }
      if (!result.error || effect === 'read') run.seen.push(sig);
      if (result.destination) {
        const url = new URL(result.destination);
        if (url.origin !== location.origin || location.href !== before) throw Error('Invalid destination');
        const language = name === 'switch_language' ? args.language : lang;
        if (language !== 'zh' && language !== 'en') throw Error('Language unavailable');
        if (url.pathname !== location.pathname) {
          // A continued navigation only needs the original request, not the old editable document.
          const first = run.messages[0];
          first.content = JSON.stringify({ priorRequest: run.priorRequest, selection: '', history: [] });
          delete run.summary;
          run.facts.hasSelection = false;
          for (const message of run.messages) {
            if (message.role === 'tool' && message.content) {
              const observation = JSON.parse(message.content);
              delete observation.view;
              message.content = JSON.stringify(observation);
            }
          }
          const pending: Pending = {
            run,
            call,
            href: url.href,
            language,
            expires: Date.now() + 20000,
            listening: onLeaving(),
          };
          sessionStorage.setItem(pendingKey, JSON.stringify(pending));
          location.assign(url.href);
          return;
        }
        close();
        if (url.hash) {
          location.hash = url.hash;
          await verifyLanding(url.href, signal);
        }
        if (language !== lang) throw Error('Language unavailable');
        await observe(run, call, { path: location.pathname, lang }, canEdit);
      } else {
        if (name === 'jump_to_section' && !result.error) {
          await verifyLanding(location.href, signal);
          if ((await current()).section !== args.id) throw Error(tr('未到达指定小节', 'Section not reached'));
        }
        if (result.text?.length > 16000) {
          result.text = result.text.slice(0, 16000);
          result.truncated = true;
        }
        await observe(run, call, result, canEdit);
      }
    }
  }

  return {
    restore: view.restore,
    multiBatch: view.multiBatch,
    async start(
      question: string,
      selection: string,
      memory: PageMemory,
      signal: AbortSignal,
      canEdit: boolean,
      demo = '',
      quote?: Quote,
      ordinaryVoice = false,
      trace = newTrace(),
    ) {
      const deadline = Date.now() + 45000;
      origin = quote;
      hadSelection = !!selection;
      focused = quote && anchors.get(quote);
      view.begin();
      const observePage = async () => {
        const initial = snapshot();
        const block = initial.blocks.find((b) => b.id === initial.selected);
        const updated =
          block?.ranges?.length === 1
            ? block.ranges[0]
            : block && !block.truncated && block.presentation !== 'original' && selection
              ? { start: 0, exact: block.current }
              : undefined;
        const offset = Math.max(0, (updated?.start || 0) - 100);
        const reading = {
          selected: initial.selected,
          recentEdits: initial.recentEdits,
          failedEdit: initial.failedEdit,
          blocks: initial.blocks
            .filter(
              (b) =>
                b.id === initial.selected ||
                b.id === initial.lastTarget ||
                (initial.selected && b.parent === initial.selected),
            )
            .map(({ id, parent, current, computed, ranges, inline, nextOffset }) => ({
              id,
              parent,
              current,
              computed,
              ranges,
              inline,
              nextOffset,
            })),
        };
        return {
          selection: updated?.exact ?? selection,
          view: canEdit ? initial : reading,
          quote:
            selection && quote?.text === selection
              ? {
                  paragraph: updated ? block?.current?.slice(offset, offset + 500) : quote.paragraph,
                  section: quote.section,
                  sectionTitle: quote.sectionTitle,
                }
              : undefined,
          page: await current(),
          pages: (await catalog()).pages,
          columns: (await catalog()).columns,
          viewport: viewport(),
        };
      };
      const previous = memory.read();
      const contextual = !!(
        selection ||
        previous.history.length ||
        previous.summary ||
        previous.earlierRequests
      );
      // The server turns this into instructions. It never receives instruction text from the page.
      const mode: Mode = { kind: 'start', voice: ordinaryVoice, contextual, edit: canEdit, recheck: false };
      let page = await observePage();
      const context = demo
        ? { history: [], summary: undefined, historyTruncated: false }
        : await memory.prepare(
            { page, question },
            (body, abort) =>
              request(trace, 'compact', body, AbortSignal.any([abort, AbortSignal.timeout(10000)])),
            signal,
            policyBytes(mode),
          );
      signal.throwIfAborted();
      if (context.summary || context.historyTruncated) page = await observePage();
      const { summary, ...recent } = context;
      // Keep page data and conversation history separate from the live user turn.
      const observation = { ...page, ...recent };
      return loop(
        {
          trace,
          deadline,
          allowIgnore: ordinaryVoice,
          facts: { events: [], hasSelection: !!selection },
          mode,
          question,
          demo,
          summary,
          seen: [],
          step: 0,
          messages: [
            { role: 'user', content: JSON.stringify(observation) },
            { role: 'user', content: JSON.stringify({ text: question }) },
          ],
        },
        signal,
        canEdit,
      );
    },
    async resume(signal: AbortSignal, trace = newTrace()) {
      for (const key of oldPendingKeys) sessionStorage.removeItem(key);
      const raw = sessionStorage.getItem(pendingKey);
      sessionStorage.removeItem(pendingKey);
      if (!raw) return;
      const pending: Pending = JSON.parse(raw);
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
      if (
        !Array.isArray(pending.run?.facts?.events) ||
        navigation?.type !== 'navigate' ||
        !Number.isFinite(pending.expires) ||
        pending.expires < Date.now() ||
        pending.href !== location.href ||
        pending.language !== lang ||
        !document.querySelector('main')
      )
        throw Error(tr('页面已变化，后续操作已停止。', 'Page changed. Remaining actions stopped.'));
      if (/^[a-f0-9-]{36}$/.test(pending.run.trace?.id)) trace.id = pending.run.trace.id;
      trace.stage = 'landing';
      pending.run.trace = trace;
      const remaining = pending.run.deadline - Date.now();
      if (!Number.isFinite(remaining) || remaining <= 0) throw Error(tr('操作已超时', 'Timed out'));
      signal = AbortSignal.any([signal, AbortSignal.timeout(Math.min(45000, remaining))]);
      pending.run.allowIgnore = false;
      await verifyLanding(pending.href, signal);
      signal.throwIfAborted();
      onLanding(pending.listening === true && !pending.run.demo);
      origin = undefined;
      focused = undefined;
      hadSelection = false;
      // Only a new document supplies an independent set of article candidates.
      delete pending.run.facts.emptySearch;
      await observe(pending.run, pending.call, { path: location.pathname, lang });
      pending.run.mode = { kind: 'resume' };
      pending.run.messages[0].content = JSON.stringify({
        priorRequest: pending.run.priorRequest,
        selection: '',
        history: [],
        page: await current(),
        pages: (await catalog()).pages,
        columns: (await catalog()).columns,
        viewport: viewport(),
      });
      view.begin();
      return loop(pending.run, signal);
    },
    cancelPending: () => sessionStorage.removeItem(pendingKey),
    pending: () =>
      sessionStorage.getItem(pendingKey) !== null ||
      oldPendingKeys.some((key) => sessionStorage.getItem(key) !== null),
  };
}
