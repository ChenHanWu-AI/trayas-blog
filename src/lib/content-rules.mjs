import { articleId } from './article-id.mjs';

function check(ok, context, message) {
  if (!ok) throw new Error(context + ': ' + message);
}

function sameSet(a, b) {
  const ids = new Set(a);
  return (
    ids.size === a.length &&
    a.length === b.length &&
    new Set(b).size === b.length &&
    b.every((value) => ids.has(value))
  );
}

export function validatePost(id, post, plan) {
  check(
    articleId.test(id) && id.startsWith(post.column + '/') && plan.columns.includes(post.column),
    id,
    'unknown column or invalid ID',
  );
  const { series, order, relatedChapters = [], solutions = [] } = post;
  const plans = plan.outlines ?? { [plan.series]: plan.orders };
  const orders = plans[series ?? plan.series];
  if (series !== undefined) {
    check(Object.hasOwn(plans, series), id, 'unknown series');
    check(orders.includes(order), id, 'unknown chapter order ' + order);
  } else check(order === undefined, id, 'order requires series');
  check(Array.isArray(relatedChapters), id, 'expected array for relatedChapters');
  for (const n of relatedChapters) check(orders.includes(n), id, 'unknown related chapter ' + n);
  check(new Set(relatedChapters).size === relatedChapters.length, id, 'duplicate relatedChapters');
  check(Array.isArray(solutions), id, 'expected array for solutions');
  check(new Set(solutions).size === solutions.length, id, 'duplicate solution');
  for (const key of solutions) check(plan.solutions.has(key), id, 'unknown solution ' + key);
  for (const key of ['date', 'updated']) {
    const value = post[key];
    if (key === 'updated' && value === undefined) continue;
    check(
      (value instanceof Date || typeof value === 'string') && Number.isFinite(+new Date(value)),
      id,
      'invalid ' + key,
    );
  }
  if (post.updated !== undefined)
    check(new Date(post.updated) >= new Date(post.date), id, 'updated precedes date');
}

export function validatePair(id, zh, en) {
  check(en, id, 'missing translation');
  for (const key of ['series', 'order', 'commentKey']) {
    check(zh[key] === en[key], id, 'mismatch in ' + key);
  }
  for (const key of ['solutions', 'relatedChapters']) {
    check(sameSet(zh[key] ?? [], en[key] ?? []), id, 'mismatch in ' + key);
  }
}

function byId(items, context) {
  const map = new Map(items.map((item) => [item.id, item]));
  check(map.size === items.length, context, 'duplicate ID');
  return map;
}

const metadata = (post) => ({ ...post, relatedChapters: post.related });

export function validateCatalog(data, plan) {
  const pairs = {};
  for (const lang of ['zh', 'en']) {
    const site = data[lang];
    const base = plan.origin + (lang === 'zh' ? '/' : '/en/');
    const entries = site.seriesList ?? [site.series];
    check(
      sameSet(
        entries.map((s) => s.id),
        Object.keys(plan.outlines ?? { [plan.series]: [] }),
      ) && entries.every((s) => s.url === base + 'series/' + s.id + '/'),
      lang,
      'invalid series catalog',
    );
    const seriesUrl = base + 'series/' + plan.series + '/';
    check(site.series.id === plan.series && site.series.url === seriesUrl, lang, 'invalid series');
    check(
      sameSet(
        plan.columns,
        site.columns.map((c) => c.id),
      ),
      lang,
      'invalid column list',
    );
    for (const c of site.columns) check(c.url === base + c.id + '/', c.id, 'invalid column URL');
    const solutions = byId(site.solutions, lang);
    for (const s of site.solutions)
      check(s.url === base + 'solutions/' + s.id + '/', s.id, 'invalid solution URL');
    const articles = byId(site.articles, lang);
    const rules = { ...plan, solutions };
    const seen = new Set();
    for (const post of site.articles) {
      validatePost(post.id, metadata(post), rules);
      check(
        post.lang === lang && post.url === base + post.id + '/',
        post.id,
        'invalid article URL or language',
      );
      const reader = post.series
        ? base + 'series/' + post.series + '/' + String(post.order).padStart(2, '0') + '/'
        : undefined;
      check(post.reader === reader, post.id, 'invalid reader URL');
      if (post.series) {
        check(!seen.has(post.series + ':' + post.order), post.id, 'duplicate chapter');
        seen.add(post.series + ':' + post.order);
      }
    }
    pairs[lang] = { articles, solutions };
  }
  const { zh, en } = pairs;
  check(zh.articles.size === en.articles.size, 'articles', 'missing translation');
  for (const [id, post] of zh.articles) {
    const other = en.articles.get(id);
    validatePair(id, metadata(post), other && metadata(other));
  }
  check(zh.solutions.size === en.solutions.size, 'solutions', 'missing translation');
  for (const [id, s] of zh.solutions) {
    const other = en.solutions.get(id);
    check(
      other &&
        s.industry === other.industry &&
        s.scenario === other.scenario &&
        sameSet(s.platforms, other.platforms),
      id,
      'solution taxonomy mismatch',
    );
  }
}
