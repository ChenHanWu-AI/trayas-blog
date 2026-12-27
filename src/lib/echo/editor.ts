// Local Echo only. The model never supplies a selector, CSS rule or executable HTML.
import { correctionFor } from './edit-correction';
import { render } from './edit-render';
import { InvalidValue, keys, requireValid, styleRules } from './edit-rules';
import { appearance, applyStyle, type Undo } from './edit-style';
import { type Anchor, resolveRanges, type Slice, spliceRanges } from './ranges';
import { notifyView } from './run-facts';

type Target = {
  node: HTMLElement;
  text: string;
  block: boolean;
  parent: HTMLElement | null;
  previous: Node | null;
  visible: string;
  ranges: Slice[];
  wasVisible?: boolean;
};
export function createView(article: Element | null, onHistory: (count: number) => void) {
  const main = document.querySelector('main');
  // IDs refer to stable source nodes. Replacement nodes are disposable projections.
  type Batch = {
    changeId: number;
    undo: Undo[];
    ids: string[];
    turn: number;
    previous: string;
    prior: typeof recent;
    effects: { changeId: number; id: string; operation: string; actual: object }[];
  };
  const history: Batch[] = [];
  let turn = 0;
  const notes = new Map<HTMLElement, HTMLElement>();
  const inView = (node: HTMLElement) => {
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.top < innerHeight && rect.bottom > 0;
  };
  const edits = new Map<HTMLElement, HTMLElement>();
  let revision = 0;
  let lastTarget = '';
  let failedAt = -1;
  let recent:
    | { p: HTMLElement; focus?: Anchor; ranges: Slice[]; visible: string; sample?: HTMLElement }
    | undefined;
  let anchor: Anchor | undefined;
  const targets = new Map<string, Target>();
  let selected = '';
  const ids = new WeakMap<HTMLElement, string>();
  // Rebind only a unique, unchanged paragraph in its original DOM slot.
  function rebind(ref: Pick<Anchor, 'node' | 'parent' | 'previous'>) {
    const old = ref.node;
    if (old.isConnected || !main || edits.has(old) || !old.matches('p:not([data-echo-patch])')) return;
    const matches = [...main.querySelectorAll('p')].filter((p) => p.isEqualNode(old));
    if (
      matches.length !== 1 ||
      matches[0].parentElement !== ref.parent ||
      matches[0].previousSibling !== ref.previous
    )
      return;
    ref.node = matches[0];
    const id = ids.get(old);
    if (id) ids.set(ref.node, id);
  }
  let next = 0;
  const idOf = (node: HTMLElement) => {
    if (!ids.has(node)) ids.set(node, (notes.has(node) ? 'n' : 'b') + ++next);
    return ids.get(node)!;
  };
  function bodyRange() {
    const first = article?.querySelector('template[data-body-start]');
    const end = article?.querySelector('template[data-body-end]');
    const range = document.createRange();
    if (first && end) {
      range.setStartAfter(first);
      range.setEndBefore(end);
    }
    return first && end ? range : undefined;
  }
  function blocksInBody() {
    const range = bodyRange();
    return [...(main?.querySelectorAll<HTMLElement>('p,[data-echo-note]') ?? [])].filter(
      (p) =>
        !p.closest('form,dialog,nav,aside,[contenteditable],.comments') &&
        (notes.has(p) ||
          (!p.closest('[data-echo-patch]') &&
            !p.querySelector('input,button,img,iframe,video,svg,canvas,textarea,select'))) &&
        (!article || range?.intersectsNode(p)),
    );
  }
  function describe(block: HTMLElement, ranges: Slice[] = [], sample?: HTMLElement) {
    const replacement = edits.get(block),
      displayed = replacement || block;
    const visible = displayed.textContent || '',
      text = block.textContent || '';
    const owner = notes.get(block);
    // Read the actual text runs. An outer span may be overridden by an inner edit.
    const styles: Array<ReturnType<typeof appearance> & { start: number; text: string }> = [];
    const walker = document.createTreeWalker(displayed, NodeFilter.SHOW_TEXT);
    let offset = 0;
    for (let textNode = walker.nextNode(); textNode && styles.length < 8; textNode = walker.nextNode()) {
      const parent = textNode.parentElement!,
        value = textNode.textContent || '';
      if (parent !== displayed && value.trim())
        styles.push({ start: offset, text: value.slice(0, 60), ...appearance(parent) });
      offset += value.length;
    }
    const id = idOf(block);
    const lastChange = history.findLast((batch) => batch.ids.includes(id));
    return {
      id,
      lastChange: lastChange?.effects.find((effect) => effect.id === id),
      original: owner || !replacement ? undefined : text.slice(0, 1200),
      role: owner ? 'annotation' : 'paragraph',
      inViewport: inView(displayed),
      originalTruncated: (!owner && replacement && text.length > 1200) || undefined,
      current: visible.slice(0, 1200),
      parent: owner && idOf(owner),
      presentation: owner ? 'after' : replacement ? 'replace' : 'original',
      truncated: visible.length > 1200 || undefined,
      nextOffset: visible.length > 1200 ? 1200 : undefined,
      ranges: ranges.length ? ranges : undefined,
      computed: appearance(sample || displayed),
      inline: styles.length ? styles : undefined,
      appendOnly: !!block.querySelector('a,code'),
    };
  }
  function register(block: HTMLElement, ranges: Slice[] = []) {
    const displayed = edits.get(block) || block;
    targets.set(idOf(block), {
      node: block,
      block: true,
      ranges,
      text: block.textContent || '',
      visible: displayed.textContent || '',
      parent: block.parentElement,
      previous: block.previousSibling,
      wasVisible: inView(displayed),
    });
  }
  // Extra pages are read only on demand. Never accept arbitrary selectors.
  function inspect(args: any) {
    const { target, offset = 0, version = 'current' } = args;
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !['current', 'original'].includes(version) ||
      Object.keys(args).some((k) => !['target', 'offset', 'version', 'structure'].includes(k))
    )
      return { error: 'Invalid reading request' };
    if (args.structure !== undefined && typeof args.structure !== 'boolean')
      return { error: 'Invalid structure' };
    if (args.structure) {
      const range = bodyRange();
      if (!range || target !== undefined || version !== 'current')
        return { error: 'Choose the current article' };
      const all = [...article!.querySelectorAll<HTMLElement>('h2,h3,li,pre,table,img')].filter(
        (el) =>
          range.intersectsNode(el) &&
          !el.closest('[hidden],[data-echo-original],form,dialog,nav,aside,[contenteditable],.comments'),
      );
      const items = all.slice(offset, offset + 12).map((el) => ({
        role: el.localName,
        section: el.matches('h2,h3') ? el.id : undefined,
        inViewport: inView(el),
        preview: (el.getAttribute('alt') || el.textContent || '').trim().slice(0, 120),
      }));
      return {
        revision,
        items,
        total: all.length,
        nextOffset: offset + items.length < all.length ? offset + items.length : undefined,
      };
    }
    const entries = blocksInBody();
    if (target !== undefined) {
      const p = entries.find((p) => idOf(p) === target);
      if (!p || (version === 'original' && notes.has(p))) return { error: 'No such source block' };
      const node = version === 'original' ? p : edits.get(p) || p;
      const raw = node.textContent || '';
      if (offset > raw.length) return { error: 'Invalid offset' };
      const text = raw.slice(offset, offset + 1200);
      if (!targets.has(target)) register(p);
      return {
        target,
        version,
        revision,
        offset,
        text,
        truncated: offset + text.length < raw.length,
        nextOffset: offset + text.length < raw.length ? offset + text.length : undefined,
        details: version === 'current' ? describe(p, targets.get(target)?.ranges) : undefined,
      };
    }
    if (version === 'original')
      return { error: 'Use target for original text or get_article_content for the source' };
    const blocks = entries.slice(offset, offset + 5).map((p) => {
      if (!targets.has(idOf(p))) register(p);
      return describe(p, targets.get(idOf(p))?.ranges);
    });
    return {
      revision,
      blocks,
      total: entries.length,
      nextOffset: offset + blocks.length < entries.length ? offset + blocks.length : undefined,
    };
  }
  function snapshot(focus?: Anchor, hasSelection = false) {
    if (focus) rebind(focus);
    anchor = focus;
    targets.clear();
    const add = (id: string, node: HTMLElement) => {
      targets.set(id, {
        node,
        text: '',
        block: false,
        ranges: [],
        parent: node.parentElement,
        previous: node.previousSibling,
        visible: '',
      });
    };
    add('page', document.body);
    if (main) add('main', main);
    if (article instanceof HTMLElement) add('article', article);
    for (const [id, selector] of Object.entries({
      chapters: '.reader-chapters',
      toc: '.toc,.reader-sections',
      columns: '.layer-index',
    })) {
      const node = main?.querySelector<HTMLElement>(selector);
      if (node) add(id, node);
    }
    if (!article)
      main
        ?.querySelectorAll<HTMLElement>(':scope > section,:scope > nav,:scope > .page-body')
        .forEach((el, i) => {
          if (![...targets.values()].some((t) => t.node === el)) add('region' + i, el);
        });
    const regions = Object.fromEntries(
      [...targets].map(([k, { node }]) => {
        const s = getComputedStyle(node);
        return [
          k,
          {
            role: node.getAttribute('aria-label') || node.classList[0],
            width: node.offsetWidth,
            font: s.fontSize,
            lineHeight: s.lineHeight,
            hidden: !node.offsetWidth,
            grid: node.matches('section,.layer-index,.page-body') || undefined,
          },
        ];
      }),
    );
    const blocks: Array<ReturnType<typeof describe>> = [];
    selected = hasSelection ? 'unsupported' : '';
    const entries = blocksInBody();
    for (const p of entries) {
      const id = idOf(p);
      const note = edits.get(p);
      const retained =
        recent?.p === p && (focus ? focus === recent.focus : !hasSelection && id === lastTarget)
          ? recent
          : undefined;
      const active = !!focus && (focus.node === p || focus.node === note || !!retained);
      const related = !!selected && notes.has(p) && idOf(notes.get(p)!) === selected;
      if (!active && id !== lastTarget && blocks.length >= (related ? 6 : 3)) continue;
      const rect = (note || p).getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      if (!active && id !== lastTarget && (rect.bottom < 0 || rect.top >= innerHeight)) continue;
      if (!p.textContent?.trim()) continue;
      const displayed = note || p;
      const visible = displayed.textContent || '';
      let ranges = retained?.ranges || [];
      if (retained && visible !== retained.visible) continue;
      if (active && !retained) {
        if (focus.node !== displayed || focus.source !== visible) continue;
        if (focus.slice.exact !== visible.trim()) ranges = [focus.slice];
      }
      register(p, ranges);
      if (active) selected = id;
      blocks.push(describe(p, ranges, retained?.sample));
    }
    const css = getComputedStyle(document.body);
    return {
      revision,
      undoDepth: history.length,
      lastTarget,
      selected: selected || undefined,
      failedEdit: failedAt === revision || undefined,
      recentEdits: history.slice(-5).map((batch) => batch.effects),
      width: innerWidth,
      background: css.backgroundColor,
      color: css.color,
      regions,
      blocks,
      totalBlocks: entries.length,
    };
  }

  function undoBatches(all: boolean | 'turn', target?: string, changeId?: number) {
    const latest = history.at(-1);
    if (!latest) return;
    let index = history.length - 1;
    if (target) {
      requireValid(targets.get(target)?.block, 'Unknown block');
      while (index >= 0 && !history[index].ids.includes(target)) index--;
      requireValid(index >= 0 && history[index].ids.length === 1, 'Undo the whole batch instead');
    } else if (all === true) index = 0;
    else if (all === 'turn') while (index > 0 && history[index - 1].turn === latest.turn) index--;
    // Verify the actual batch before removing anything, even on a selective undo.
    if (changeId !== undefined)
      requireValid(
        (target ? history[index] : latest).changeId === changeId,
        'No matching latest change. Nothing undone.',
      );
    const isolated = index < history.length - 1 && !!target;
    const removed = history.splice(index, target ? 1 : history.length - index);
    for (const batch of removed.reverse()) {
      batch.undo.reverse().forEach((fn) => fn());
      if (!isolated) {
        lastTarget = batch.previous;
        recent = batch.prior;
      }
    }
    if (
      recent &&
      (!recent.p.isConnected ||
        recent.sample?.isConnected === false ||
        (edits.get(recent.p) || recent.p).textContent !== recent.visible)
    )
      recent = undefined;
    if (lastTarget.startsWith('n') && ![...notes.keys()].some((p) => idOf(p) === lastTarget)) lastTarget = '';
    revision++;
  }
  function applyBatch(args: any, lostSelection: boolean) {
    const undo: Undo[] = [];
    try {
      keys(args, ['revision', 'changes', 'undo', 'target', 'changeId']);
      const specific = args.undo === 'last' || args.undo === 'turn';
      requireValid(
        specific ? Number.isSafeInteger(args.changeId) && args.changeId > 0 : args.changeId === undefined,
        'Use a confirmed changeId only with undo last or turn. Nothing undone.',
      );
      requireValid(
        args.target === undefined ||
          (args.undo === 'last' && typeof args.target === 'string' && !!args.target),
      );
      requireValid(args.revision === revision, 'Stale view');
      if (lostSelection)
        requireValid(
          anchor &&
            args.changes?.length === 1 &&
            args.changes[0]?.target === selected &&
            targets.get(selected)?.block,
          'Selection changed. Repeat with the intended selection.',
        );
      if (args.undo !== undefined) {
        requireValid(
          args.changes === undefined && ['last', 'all', 'turn'].includes(args.undo) && history.length,
          'Nothing to undo',
        );
        requireValid(
          args.undo === 'all' || failedAt !== revision,
          'No confirmed change from the failed request. Use the local undo button for an earlier change.',
        );
        undoBatches(args.undo === 'turn' ? 'turn' : args.undo === 'all', args.target, args.changeId);
        return { restored: true, revision, undone: args.changeId };
      }
      const changes = args.changes;
      requireValid(
        Array.isArray(changes) && changes.length > 0 && changes.length <= 8 && history.length < 30,
      );
      const used = new Set<string>();
      const width = document.documentElement.scrollWidth;
      const previous = lastTarget,
        previousRange = recent;
      const outcomes: Array<{
        id: string;
        operation: 'append' | 'replace' | 'style';
        actual: Record<string, string | number>;
        visible: boolean;
        status: 'adapted' | 'applied';
      }> = [];
      const affected: string[] = [];
      const anchorsBefore = new Map(
        [...targets].map(([key, t]) => {
          if (t.block) rebind(t);
          return [key, !t.wasVisible || inView(edits.get(t.node) || t.node)];
        }),
      );
      undo.push(() => {
        lastTarget = previous;
        recent = previousRange;
      });
      for (const change of changes) {
        keys(change, ['target', 'style', 'replace', 'after', 'ranges']);
        const { target: id, style } = change;
        if (style !== undefined) {
          keys(style, Object.keys(styleRules));
          const values = Object.values(style);
          requireValid(values.length && values.every((v) => typeof v === 'string' || typeof v === 'number'));
        }
        const replace = Object.hasOwn(change, 'replace');
        requireValid(!replace || !Object.hasOwn(change, 'after'), 'Conflicting paragraph edits');
        const content = replace ? change.replace : change.after;
        const t = targets.get(id);
        requireValid(t, 'Unknown target. Read the current view.');
        requireValid(
          t.node.isConnected && (!t.block || t.node.textContent === t.text),
          'Target changed. Read the current view.',
        );
        requireValid(!used.has(id), 'Repeated target. Combine replace and style in one change.');
        requireValid(content !== undefined || style);
        if (t.block) {
          const owner = notes.get(t.node);
          requireValid(
            !selected || id === selected || (owner && idOf(owner) === selected),
            'Choose the selected paragraph',
          );
          requireValid(
            selected === id || anchorsBefore.get(id),
            'Reading position changed. Select the intended paragraph again.',
          );
          requireValid(
            main?.contains(t.node) &&
              t.node.parentElement === t.parent &&
              !t.node.closest('form,dialog,nav,aside,[contenteditable],.comments'),
            'Target moved',
          );
        }
        used.add(id);
        let p = t.node;
        const old = edits.get(p);
        if (replace && t.visible.length > 1200 && !change.ranges && !t.ranges.length)
          throw Error('Long block. Select the exact text to change.');
        let node = old || p;
        requireValid(
          !t.block ||
            (node.isConnected &&
              (node.textContent || '') === t.visible &&
              (!old || p.nextElementSibling === old)),
          'Displayed text changed',
        );
        requireValid(
          change.ranges === undefined || (t.block && change.after === undefined),
          'Ranges require inline editing',
        );
        const locked = selected === id || change.ranges === undefined ? t.ranges : [];
        const ranges = change.after === undefined ? resolveRanges(t.visible, change.ranges, locked) : [];
        if (ranges.length && style)
          requireValid(
            !['gridColumns', 'textAlign', 'maxWidth', 'display', 'gap'].some((k) => Object.hasOwn(style, k)),
            'Layout changes require a block, not a text range.',
          );
        const inline = ranges.length ? spliceRanges(node, ranges, content) : undefined;
        if (change.after !== undefined) {
          requireValid(t.block, 'Content requires a paragraph');
          const owner = notes.get(p) || p;
          let tail = edits.get(owner) || owner;
          for (const [child, parent] of notes) if (parent === owner) tail = edits.get(child) || child;
          requireValid(tail.isConnected && tail.parentElement === owner.parentElement, 'Annotation moved');
          node = render(content);
          node.dataset.echoNote = '';
          tail.after(node);
          notes.set(node, owner);
          p = node;
          undo.push(() => {
            notes.delete(node);
            node.remove();
          });
        } else if (content !== undefined || inline) {
          requireValid(t.block, 'Content requires a paragraph');
          requireValid(
            !replace || !p.querySelector('a,code'),
            'Keep linked or code paragraphs intact; append instead',
          );
          node = inline?.node || render(content);
          node.removeAttribute('data-echo-note');
          if (!inline && (old || p).style.length) node.style.cssText = (old || p).style.cssText;
          const hidden = p.hasAttribute('data-echo-original');
          undo.push(() => {
            if (old) {
              node.replaceWith(old);
              edits.set(p, old);
            } else {
              node.remove();
              edits.delete(p);
            }
            p.toggleAttribute('data-echo-original', hidden);
          });
          if (old) old.replaceWith(node);
          else p.after(node);
          edits.set(p, node);
          p.toggleAttribute('data-echo-original', inline ? !old || hidden : replace);
        }
        for (const part of inline?.fragments || [node]) {
          if (style) applyStyle(part, style, id, undo);
          if (style?.fontSize)
            requireValid(
              parseFloat(getComputedStyle(part).fontSize) === style.fontSize,
              'Font change ineffective',
            );
          if (inline) {
            const css = getComputedStyle(part);
            requireValid(
              part.getClientRects().length && css.visibility === 'visible',
              'Text range not visible',
            );
            for (const key of ['color', 'backgroundColor', 'fontWeight', 'fontStyle'] as const)
              if (style?.[key]) requireValid(css[key] === part.style[key], 'Text style ineffective');
            if (style?.textDecoration)
              requireValid(css.textDecorationLine === style.textDecoration, 'Text decoration ineffective');
          }
        }
        if (style?.display === 'none') requireValid(getComputedStyle(node).display === 'none');
        const rect = node.getBoundingClientRect();
        requireValid(style?.display === 'none' || (rect.width > 0 && rect.height > 0), 'Target not visible');
        if (node.hasAttribute('data-echo-patch')) {
          requireValid(rect.height <= Math.max(1200, innerHeight * 3), 'Edit exceeds reading height');
        }
        const actualId = t.block ? idOf(p) : id;
        const sample = inline?.fragments[0] || node;
        const css = getComputedStyle(sample);
        const actual: Record<string, string | number> = {};
        for (const key of Object.keys(style || {}))
          actual[key] =
            key === 'gridColumns'
              ? css.gridTemplateColumns === 'none'
                ? 0
                : css.gridTemplateColumns.split(' ').length
              : css.getPropertyValue(key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()));
        const adapted = style?.gridColumns !== undefined && actual.gridColumns !== style.gridColumns;
        affected.push(actualId);
        outcomes.push({
          id: actualId,
          operation: change.after !== undefined ? 'append' : replace ? 'replace' : 'style',
          actual,
          visible: !!rect.width && !!rect.height,
          status: adapted ? 'adapted' : 'applied',
        });
        lastTarget = actualId;
        if (t.block && change.after === undefined && (!selected || selected === id)) {
          // Follow the user's selection through length changes, not the last sub-edit.
          const visible = node.textContent || '';
          const scope = selected === id && t.ranges.length === 1 ? t.ranges[0] : undefined;
          const ranges = scope
            ? [
                {
                  start: scope.start,
                  exact: visible.slice(
                    scope.start,
                    scope.start + scope.exact.length + visible.length - t.visible.length,
                  ),
                },
              ]
            : selected === id
              ? []
              : inline?.updated || [];
          recent = {
            p,
            focus: selected === id ? anchor : undefined,
            ranges,
            visible,
            sample: inline?.fragments[0],
          };
        }
      }
      requireValid(
        document.documentElement.scrollWidth <= Math.max(innerWidth, width) + 1,
        'Horizontal overflow',
      );
      // The first closure is only for failure mid-batch. Independent undo preserves newer focus.
      // revision also advances on undo. A successful batch ID cannot be reused on this page.
      const changeId = revision + 1;
      const effects = outcomes.map(({ id, operation, actual }) => ({ changeId, id, operation, actual }));
      history.push({
        changeId,
        undo: undo.slice(1),
        turn,
        ids: affected,
        previous,
        prior: previousRange,
        effects,
      });
      revision++;
      return { changeId, applied: affected, outcomes, revision, undoDepth: history.length };
    } catch (e) {
      undo.reverse().forEach((fn) => fn());
      const error = e instanceof Error ? e.message : 'Invalid edit';
      if (e instanceof InvalidValue && args.changes.length === 1) {
        const node = targets.get(args.changes[0].target)!.node;
        return { error, correction: correctionFor(revision, args.changes[0], edits.get(node) || node) };
      }
      return { error };
    }
  }
  // Finish the transaction before notifying UI, including on manual undo.
  function edit(args: unknown, lostSelection = false) {
    const result = applyBatch(args, lostSelection);
    if (!('error' in result)) notifyView(onHistory, history.length);
    return result;
  }
  function restore(...args: Parameters<typeof undoBatches>) {
    undoBatches(...args);
    notifyView(onHistory, history.length);
  }
  window.addEventListener('pagehide', () => restore(true));
  return {
    get revision() {
      return revision;
    },
    snapshot,
    edit,
    restore,
    inspect,
    begin: () => {
      turn++;
    },
    markUncommitted(before: number) {
      if (history.length && revision === before) failedAt = revision;
    },
    multiBatch: () => history.length > 1 && history.at(-1)!.turn === history.at(-2)!.turn,
  };
}
