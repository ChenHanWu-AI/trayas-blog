const article = document.querySelector('article.post');
if (article && !document.querySelector('#artalk')) {
  const en = location.pathname.startsWith('/en/');
  const url = new URL(
    document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href || location.href,
  ).pathname.replace(/^\/en\//, '/');
  const section = document.createElement('section');
  section.className = 'comments';
  section.innerHTML =
    '<h2>' +
    (en ? 'Comments' : '评论') +
    '</h2><form><input maxlength="64"><textarea required maxlength="2000"></textarea><button type="submit">' +
    (en ? 'Submit for review' : '提交审核') +
    '</button></form><output role="status"></output><div></div>';
  const form = section.querySelector('form')!;
  const nick = section.querySelector('input')!;
  const content = section.querySelector('textarea')!;
  const status = section.querySelector('output')!;
  const list = section.querySelector('div')!;
  nick.placeholder = en ? 'Name (optional)' : '昵称（可选）';
  content.placeholder = en ? 'Leave a comment' : '写下评论';
  for (const el of [nick, content]) {
    el.setAttribute('aria-label', el.placeholder);
    el.style.cssText =
      'display:block;width:100%;padding:12px;margin:10px 0;border:1px solid currentColor;border-radius:8px;background:transparent;color:inherit;font:inherit';
  }
  article.append(section);
  async function request(action: string) {
    const res = await fetch('/local-comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        action === 'add' ? { action, url, nick: nick.value, content: content.value } : { action, url },
      ),
    });
    if (!res.ok) throw Error();
    return res.json();
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = form.querySelector('button')!;
    button.disabled = true;
    try {
      await request('add');
      content.value = '';
      status.textContent = en ? 'Awaiting review' : '已提交，等待审核';
    } catch {
      status.textContent = en ? 'Unable to submit' : '提交失败';
    } finally {
      button.disabled = false;
    }
  };
  request('list')
    .then(({ items }) => {
      for (const item of items) {
        const heading = document.createElement('strong'),
          body = document.createElement('p');
        heading.textContent =
          (item.pinned ? (en ? 'Pinned · ' : '置顶 · ') : '') +
          (item.nick || (en ? 'Anonymous' : '匿名')) +
          ' · ' +
          item.created_at;
        body.textContent = item.content;
        list.append(heading, body);
      }
    })
    .catch(() => {
      list.textContent = en ? 'Comments unavailable' : '评论加载失败';
    });
}
export {};
