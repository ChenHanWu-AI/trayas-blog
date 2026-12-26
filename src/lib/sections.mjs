import { unified } from 'unified';
import markdown from 'remark-parse';
import gfm from 'remark-gfm';
import { toString } from 'mdast-util-to-string';
const parser = unified().use(markdown).use(gfm);
/** @typedef {{ start: number, end: number, anchor: string, path: string, text: string }} Passage */
// Keep fenced code, GFM tables, lists and other top-level nodes intact.
export function splitSections(text, headings, size = 1600) {
  /** @type {Passage[]} */
  const chunks = [];
  const path = [];
  const tree = parser.parse(text);
  const slugs = new Map();
  let ordinal = 0;
  function visit(node) {
    if (node.type === 'heading') slugs.set(node, headings[ordinal++]);
    node.children?.forEach(visit);
  }
  visit(tree);
  let current,
    anchor = '';
  for (const node of tree.children) {
    const start = node.position.start.offset,
      end = node.position.end.offset;
    if (node.type === 'heading') {
      const h = slugs.get(node);
      path.length = node.depth - 1;
      path.push(toString(node));
      anchor = h?.depth === node.depth ? h.slug : '';
      current = undefined;
      continue;
    }
    if (node.type === 'definition' || node.type === 'html') {
      current = undefined;
      continue;
    }
    if (!current || end - current.start > size) {
      current = { start, end, anchor, path: path.filter(Boolean).join(' › '), text: text.slice(start, end) };
      chunks.push(current);
    } else {
      current.end = end;
      current.text = text.slice(current.start, end);
    }
  }
  return chunks;
}
