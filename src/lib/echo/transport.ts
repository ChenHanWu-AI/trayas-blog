import { readingSection } from '../reading-position';
import { article, tr } from './page';

export async function post(path: string, body: string | ArrayBuffer, signal: AbortSignal, scene?: string) {
  const headers: Record<string, string> = scene
    ? { 'Content-Type': 'application/octet-stream', 'X-Echo-Scene': scene }
    : { 'Content-Type': 'application/json' };
  if (path === 'voice') {
    const meta = JSON.parse(article?.getAttribute('data-reading') || '{}');
    const heading =
      article && readingSection(Array.from(document.querySelectorAll<HTMLAnchorElement>('#toc-list a')));
    const hints = [
      'Echo',
      '艾可',
      heading?.textContent,
      meta.title,
      meta.series,
      meta.column,
      article?.getAttribute('data-echo-tags'),
      document.querySelector('main h1')?.textContent,
      document.querySelector<HTMLMetaElement>('meta[name="echo-columns"]')?.content,
    ];
    const words = new Set<string>();
    let remaining = 320;
    for (const word of hints
      .join(',')
      .split(/[,，、]/)
      .map((v) => v.trim())) {
      if (!word || word.length > Math.min(64, remaining) || words.has(word)) continue;
      words.add(word);
      remaining -= word.length + 1;
    }
    headers['X-Echo-Hints'] = encodeURIComponent([...words].join(','));
  }
  const r = await fetch('http://127.0.0.1:' + (Number(location.port) - 1) + '/' + path, {
    method: 'POST',
    headers,
    body,
    signal,
    credentials: 'omit',
    redirect: 'error',
  });
  if (!r.ok) throw Error('Echo HTTP ' + r.status);
  const data = await r.json().catch(() => {
    throw Error(tr('响应格式无效。', 'Invalid response.'));
  });
  if (!data || typeof data !== 'object') throw Error(tr('响应格式无效。', 'Invalid response.'));
  if (data.error) throw Error(data.error);
  return data;
}
