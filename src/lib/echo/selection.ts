import { article } from './page';
import { type Anchor, captureRange } from './ranges';

function selectionBounds() {
  const start = article?.querySelector('template[data-body-start]');
  const end = article?.querySelector('template[data-body-end]');
  if (!start || !end) return;
  const range = document.createRange();
  range.setStartAfter(start);
  range.setEndBefore(end);
  return range;
}

export const anchors = new WeakMap<Quote, Anchor>();
export type Quote = { text: string; paragraph: string; sectionTitle?: string; section?: string };
export function sameAnchor(left: Quote, right: Quote) {
  const leftAnchor = anchors.get(left),
    rightAnchor = anchors.get(right);
  return (
    leftAnchor?.node === rightAnchor?.node &&
    leftAnchor?.slice.start === rightAnchor?.slice.start &&
    leftAnchor?.slice.exact === rightAnchor?.slice.exact
  );
}
export function selectedQuote(): Quote | undefined {
  const sel = window.getSelection();
  const body = selectionBounds();
  if (!body || !sel || sel.isCollapsed || sel.rangeCount !== 1) return;
  const r = sel.getRangeAt(0);
  if (
    !body.isPointInRange(r.startContainer, r.startOffset) ||
    !body.isPointInRange(r.endContainer, r.endOffset)
  )
    return;
  const text = sel.toString().trim().slice(0, 800);
  if (!text) return;
  const origin = r.startContainer;
  const element = origin instanceof Element ? origin : origin.parentElement;
  const selector = 'p,li,pre,td,th,h2,h3,blockquote,[data-echo-patch]';
  const block =
    element?.closest(selector) ??
    [...article!.querySelectorAll(selector)].find((el) => body.intersectsNode(el) && r.intersectsNode(el));
  const heading = [...article!.querySelectorAll('h2,h3')]
    .reverse()
    .find(
      (el) =>
        body.intersectsNode(el) &&
        (el === block || el.contains(r.startContainer) || r.comparePoint(el, 0) < 0),
    );
  const content = block?.textContent ?? '';
  let offset = 0;
  if (block?.contains(origin)) {
    const before = document.createRange();
    before.selectNodeContents(block);
    before.setEnd(origin, r.startOffset);
    offset = Math.max(0, before.toString().length - 100);
  }
  const quote = {
    text,
    paragraph: content.slice(offset, offset + 500),
    sectionTitle: heading?.textContent?.trim().slice(0, 160),
    section: heading?.id,
  };
  const anchor = element?.closest<HTMLElement>('[data-echo-patch]') ?? element?.closest('p');
  const point = anchor && captureRange(anchor, r);
  if (point) anchors.set(quote, point);
  return quote;
}

export function viewport() {
  const body = selectionBounds();
  if (!body) return '';
  return [...article!.querySelectorAll('p,li,pre')]
    .filter((el) => {
      const rect = el.getBoundingClientRect();
      return (
        !el.closest('[data-echo-original]') &&
        body.intersectsNode(el) &&
        rect.top < innerHeight &&
        rect.bottom > 0
      );
    })
    .map((el) => el.textContent?.trim())
    .join(' ')
    .slice(0, 100);
}
