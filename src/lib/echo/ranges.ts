// DOM Range offsets and JS string offsets both use UTF-16. No document selectors from the model.
export type Slice = { start: number; exact: string };
export type Anchor = {
  node: HTMLElement;
  source: string;
  slice: Slice;
  parent: HTMLElement | null;
  previous: Node | null;
};

export function captureRange(node: HTMLElement, range: Range): Anchor | undefined {
  if (!node.contains(range.startContainer) || !node.contains(range.endContainer)) return;
  const prefix = range.cloneRange();
  prefix.selectNodeContents(node);
  prefix.setEnd(range.startContainer, range.startOffset);
  const raw = range.toString(),
    exact = raw.trim();
  const start = prefix.toString().length + raw.length - raw.trimStart().length;
  const source = node.textContent || '';
  if (exact && source.slice(start, start + exact.length) === exact)
    return {
      node,
      source,
      slice: { start, exact },
      parent: node.parentElement,
      previous: node.previousSibling,
    };
}

const end = (r: Slice) => r.start + r.exact.length;
function valid(ok: unknown): asserts ok {
  if (!ok) throw Error('Ambiguous or changed text range. Select the intended text again.');
}

// Only unique text or a verified occurrence. A missing match never expands to its paragraph.
export function resolveRanges(text: string, requested: unknown, limit: Slice[] = []): Slice[] {
  if (requested === undefined && !limit.length) return [];
  const raw = requested === undefined ? limit : requested;
  valid(Array.isArray(raw) && raw.length > 0 && raw.length <= 12);
  const result = raw
    .map((item) => {
      valid(
        item &&
          typeof item.exact === 'string' &&
          item.exact.trim() &&
          item.exact.length <= 1200 &&
          Object.keys(item).every((k) => k === 'start' || k === 'exact' || k === 'occurrence'),
      );
      const { exact, occurrence } = item;
      let start = item.start;
      if (occurrence !== undefined)
        valid(start === undefined && Number.isSafeInteger(occurrence) && occurrence > 0);
      if (start === undefined) {
        const matches: number[] = [];
        for (const scope of limit.length ? limit : [{ start: 0, exact: text }]) {
          for (
            let i = scope.exact.indexOf(exact);
            i !== -1;
            i = scope.exact.indexOf(exact, i + (occurrence === undefined ? 1 : exact.length))
          )
            matches.push(scope.start + i);
        }
        valid(occurrence !== undefined || matches.length === 1);
        start = matches[(occurrence ?? 1) - 1];
      }
      valid(Number.isInteger(start) && start >= 0 && text.startsWith(exact, start));
      const r = { start, exact };
      valid(!limit.length || limit.some((l) => start >= l.start && end(r) <= end(l)));
      return r;
    })
    .sort((a, b) => a.start - b.start);
  valid(result.every((r, i) => !i || end(result[i - 1]) <= r.start));
  return result;
}

// Work on a detached copy. Keep inline emphasis around untouched text and preserve the source DOM.
export function spliceRanges(source: HTMLElement, ranges: Slice[], replacement?: string) {
  if (
    source.querySelector(
      ':not(span,strong,em,b,i,u,s,small,sup,sub,mark,abbr,q,cite,del,ins,bdi,bdo),[contenteditable],[id]',
    )
  )
    throw Error('Select text in a simple paragraph without links, code or embedded elements.');
  if (replacement !== undefined)
    valid(
      typeof replacement === 'string' &&
        replacement.trim() &&
        replacement.length <= 1200 &&
        !/<[^<>]*>/.test(replacement),
    );
  const node = source.cloneNode(true) as HTMLElement;
  node.removeAttribute('id');
  node.dataset.echoPatch = 'true';
  if (!source.hasAttribute('data-echo-patch')) node.dataset.echoInline = '';
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const runs: { node: Text; start: number }[] = [];
  let offset = 0;
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    runs.push({ node: n, start: offset });
    offset += n.length;
  }
  const fragments: HTMLElement[] = [];
  let expected = source.textContent || '';
  for (const r of [...ranges].reverse()) {
    expected = expected.slice(0, r.start) + (replacement ?? r.exact) + expected.slice(end(r));
    for (const run of runs) {
      const a = Math.max(0, r.start - run.start),
        b = Math.min(run.node.length, end(r) - run.start);
      if (b <= a) continue;
      const part = run.node.splitText(a);
      part.splitText(b - a);
      if (replacement !== undefined && run.start + a !== r.start) {
        part.remove();
        continue;
      }
      const span = document.createElement('span');
      span.textContent = replacement ?? part.data;
      part.replaceWith(span);
      fragments.push(span);
    }
  }
  valid(fragments.length && node.textContent === expected && expected.length <= 4000);
  let shift = 0;
  const updated = ranges.map((r) => {
    const exact = replacement ?? r.exact,
      start = r.start + shift;
    shift += exact.length - r.exact.length;
    return { start, exact };
  });
  return { node, fragments, updated };
}
