import { parseFragment, serialize } from 'parse5';

// RSS readers may resolve relative URLs against the feed instead of the post.
export function feedHtml(html, articleUrl) {
  const fragment = parseFragment(html);
  function visit(node) {
    for (const attr of node.attrs ?? []) {
      if (!['href', 'src', 'poster'].includes(attr.name) || !attr.value) continue;
      if (attr.namespace) continue;
      attr.value = new URL(attr.value, articleUrl).href;
    }
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(fragment);
  return serialize(fragment);
}
