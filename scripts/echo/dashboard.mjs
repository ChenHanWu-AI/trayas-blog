import { config } from '../../site.config.mjs';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomUUID, timingSafeEqual } from 'node:crypto';

export const port = Number(process.env.PUBLIC_ECHO_PORT ?? 48773);
if (!Number.isInteger(port) || port < 1025 || port > 65535) throw Error('Invalid Echo port');
const origin = 'http://127.0.0.1:' + port;
const worker = fileURLToPath(new URL('./dashboard.py', import.meta.url));
let password = process.env.TRAYAS_ADMIN_PASSWORD;
const username = process.env.TRAYAS_ADMIN_USER || 'admin';

function run(payload) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      process.env.TRAYAS_PYTHON || 'python',
      ['-X', 'utf8', '-B', worker],
      { timeout: 10000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
      (err, out) => {
        if (err) reject(new Error('Dashboard operation failed'));
        else resolve(out);
      },
    );
    child.stdin.on('error', reject);
    child.stdin.end(JSON.stringify(payload));
  });
}

function authorize(req, res) {
  if (!password) {
    res
      .writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
      .end('请在本机配置 TRAYAS_ADMIN_PASSWORD 后启动服务。');
    return false;
  }
  const expected = Buffer.from('Basic ' + Buffer.from(username + ':' + password).toString('base64'));
  const actual = Buffer.from(req.headers.authorization || '');
  if (actual.length === expected.length && timingSafeEqual(actual, expected)) return true;
  res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Trayas local", charset="UTF-8"' }).end();
  return false;
}

function track(req, res, path) {
  let visitor = req.headers.cookie?.match(/(?:^|; *)trayas_local=([a-f0-9-]{36})(?:;|$)/)?.[1];
  if (!visitor) {
    visitor = randomUUID();
    res.setHeader(
      'Set-Cookie',
      'trayas_local=' + visitor + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800',
    );
  }
  let ref = '';
  try {
    const source = new URL(req.headers.referer);
    if (['https:', 'http:'].includes(source.protocol) && source.origin !== origin) ref = source.hostname;
  } catch {}
  res.once('finish', () => {
    if (res.statusCode !== 200 || !String(res.getHeader('Content-Type')).includes('text/html')) return;
    run({
      op: 'visit',
      data: { path, ref, visitor, ua: (req.headers['user-agent'] || '').slice(0, 512) },
    }).catch(() => console.warn('Local metrics unavailable'));
  });
}

export function dashboard(req, res, next) {
  const path = req.url.split('?')[0];
  const admin = path === '/admin' || path.startsWith('/admin/') || path === '/stats/';
  const comments = path === '/local-comments';
  if (req.headers.host !== '127.0.0.1:' + port) return res.writeHead(403).end();
  if (!admin && !comments) {
    if (
      !config.analytics &&
      req.method === 'GET' &&
      !path.startsWith('/artalk/') &&
      /^\/(?:[\w%-]+\/)*$/.test(path) &&
      process.env.TRAYAS_STATS !== '0'
    )
      track(req, res, path);
    return next();
  }
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (admin && req.headers['sec-fetch-site'] === 'cross-site' && req.method !== 'GET')
    return res.writeHead(403).end();
  if (admin && setup(req, res, path)) return;
  if (admin && !authorize(req, res)) return;
  if (['/admin', '/admin/', '/stats/'].includes(path)) return next();
  if (path === '/admin/settings') {
    if (
      req.method !== 'POST' ||
      req.headers.origin !== origin ||
      req.headers['content-type'] !== 'application/json'
    )
      return res.writeHead(403).end();
    update(req, res).catch(() => res.writeHead(503).end());
    return;
  }
  const op = new Map([
    ['/admin/stats', 'stats'],
    ['/admin/comments', 'admin'],
    ['/local-comments', 'public'],
  ]).get(path);
  if (!op) return res.writeHead(404).end();
  if (
    op === 'stats'
      ? req.method !== 'GET'
      : req.method !== 'POST' ||
        req.headers.origin !== origin ||
        req.headers['content-type']?.split(';')[0] !== 'application/json'
  )
    return res.writeHead(403).end();
  handle(req, res, op).catch(() => res.writeHead(400).end());
}

async function handle(req, res, op) {
  let body = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 12000) throw Error();
  }
  const data = JSON.parse(body || '{}');
  const response = await fetch(origin + '/search-index.json', {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error();
  const entries = (await response.json()).filter((e) => e.lang === 'zh' && e.commentKey);
  if (op === 'public') {
    const article = entries.find((e) => e.url === data.url);
    if (!article) throw Error();
    data.article = article.commentKey;
  }
  const articles = entries.map((e) => [e.commentKey, e.title]);
  if (config.comments && op === 'public') throw Error();
  const output = await run({ op, data, articles, artalk: config.comments });
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(output);
}

async function update(req, res) {
  req.setEncoding('utf8');
  let body = '';
  for await (const part of req) {
    body += part;
    if (body.length > 2048) throw Error();
  }
  const r = await fetch('http://127.0.0.1:' + (port - 1) + '/settings', {
    method: 'POST',
    redirect: 'error',
    headers: {
      Origin: origin,
      Authorization: process.env.TRAYAS_BRIDGE
        ? 'Bearer ' + process.env.TRAYAS_BRIDGE
        : req.headers.authorization,
      'Content-Type': 'application/json',
    },
    body,
    signal: AbortSignal.timeout(4000),
  });
  const output = await r.text();
  res.writeHead(r.status, { 'Content-Type': 'application/json' }).end(output);
}

// Optional single-user bootstrap for a trusted loopback session only.
function setup(req, res, path) {
  if (process.env.TRAYAS_LOCAL_SETUP !== '1' || password || path !== '/admin/') return false;
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  );
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (req.method === 'GET') {
    res.end(
      '<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>本机后台初始化</title><style>body{font:16px/1.7 system-ui;max-width:390px;margin:12vh auto;padding:24px;color:#202622}input,button{font:inherit;box-sizing:border-box;width:100%;padding:10px;margin:6px 0;border:1px solid #ccc;border-radius:8px}button{background:#174a39;color:white}</style><h2>设置本机管理员密码</h2><p>账户 admin · 仅本次预览有效。请勿使用官网密码或模型密钥。</p><form method="post"><input type="password" name="first" placeholder="至少 12 位" autocomplete="new-password" minlength="12" maxlength="128" required><input type="password" name="second" placeholder="再次输入" autocomplete="new-password" required><button>设置并登录</button></form></html>',
    );
  } else if (
    req.method === 'POST' &&
    req.headers.origin === origin &&
    req.headers['content-type'] === 'application/x-www-form-urlencoded'
  ) {
    let body = '';
    req.on('data', (chunk) => {
      if (body.length <= 4096) body += chunk;
    });
    req.on('end', () => {
      const data = new URLSearchParams(body),
        first = data.get('first');
      if (
        password ||
        !first ||
        first.length < 12 ||
        first.length > 128 ||
        first !== data.get('second') ||
        first.startsWith('sk-')
      ) {
        res.writeHead(400).end('设置未成功。请返回检查两次输入，或刷新后登录。');
        return;
      }
      password = first;
      res.writeHead(303, { Location: '/admin/#echo' }).end();
    });
  } else res.writeHead(403).end();
  return true;
}
