import { allowedTags, checkValue, requireValid } from './edit-rules';

// A tiny vector subset. No URLs, external resources, events, styles, scripts or animation.
function vector(part: string, parent: Element) {
  const m = /^<(svg|line|rect|circle|text)([^<>]*)>$/.exec(part);
  if (!m) return;
  const [, tag, raw] = m;
  const isRoot = tag === 'svg';
  requireValid(isRoot ? parent.namespaceURI !== 'http://www.w3.org/2000/svg' : parent.localName === 'svg');
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  const attr = /\s+([a-zA-Z-]+)="([^"]*)"/gy;
  let i = 0;
  while (i < raw.length) {
    if (/^\s*\/?$/.test(raw.slice(i))) break;
    const a = attr.exec(raw);
    requireValid(a, 'Invalid vector attribute');
    i = attr.lastIndex;
    const [, key, value] = a;
    requireValid(!el.hasAttribute(key));
    if (isRoot) {
      requireValid(key === 'viewBox' && /^0 0 [1-9]\d{1,2} [1-9]\d{1,2}$/.test(value));
    } else if (key === 'fill' || key === 'stroke') {
      requireValid(/^(none|currentColor|#[0-9a-fA-F]{6})$/.test(value));
    } else if (key === 'text-anchor') {
      requireValid(['start', 'middle', 'end'].includes(value));
    } else {
      requireValid(
        /^(x|y|x1|x2|y1|y2|cx|cy|r|rx|width|height|stroke-width|font-size)$/.test(key) &&
          /^\d{1,3}(\.\d{1,2})?$/.test(value),
      );
    }
    el.setAttribute(key, value);
  }
  if (isRoot) {
    requireValid(el.hasAttribute('viewBox'));
    el.setAttribute('fill', 'currentColor');
  }
  parent.append(el);
  return el;
}

// Construct inert nodes directly. HTML attributes are never accepted.
export function render(text: string) {
  requireValid(typeof text === 'string' && text.trim() && text.length <= 4000);
  const root = document.createElement('div');
  root.dataset.echoPatch = 'true';
  const stack: Element[] = [root];
  let count = 0;
  for (const part of text.split(/(<[^<>]*>)/g)) {
    const parent = stack[stack.length - 1];
    if (!part.startsWith('<') || !part.endsWith('>')) {
      parent.append(part);
      continue;
    }
    requireValid(++count <= 200 && stack.length <= 12, 'Markup too complex');
    const shape = vector(part, parent);
    if (shape) {
      if (!part.endsWith('/>')) stack.push(shape);
      continue;
    }
    const name = part.slice(part.startsWith('</') ? 2 : 1, -1);
    if (part.startsWith('</')) {
      checkValue(stack.length > 1 && parent.localName === name, 'Unbalanced markup');
      stack.pop();
    } else {
      checkValue(
        parent.namespaceURI === 'http://www.w3.org/1999/xhtml' && allowedTags.has(name),
        'Unsupported markup',
      );
      const child = document.createElement(name);
      parent.append(child);
      if (name !== 'br') stack.push(child);
    }
  }
  checkValue(stack.length === 1 && root.textContent?.trim(), 'Incomplete edit');
  return root;
}
