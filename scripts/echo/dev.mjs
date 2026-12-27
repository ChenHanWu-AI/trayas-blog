import { dashboard as localAdmin, port } from './dashboard.mjs';
import { config } from '../../site.config.mjs';
import { dev } from 'astro';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Dev server only. Keep the dashboard out of Astro routes, feeds and static output.
const dashboard = {
  name: 'echo-local-dashboard',
  configureServer(vite) {
    vite.middlewares.use(localAdmin);
    vite.middlewares.use((req, res, next) => {
      const path = req.url?.split('?')[0];
      if (path !== '/admin' && path !== '/admin/' && path !== '/stats/') return next();
      if (req.headers.host !== '127.0.0.1:' + port || req.method !== 'GET') {
        res.writeHead(403).end();
        return;
      }
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      if (path === '/admin') {
        res.writeHead(302, { Location: '/admin/' }).end();
        return;
      }
      const html = readFileSync(new URL('./admin.html', import.meta.url), 'utf8');
      const placeholder = '__TRAYAS_NONCE__';
      if (
        html.split(placeholder).length !== 2 ||
        !/<script\b[^>]*\snonce\s*=\s*"__TRAYAS_NONCE__"/i.test(html)
      ) {
        res.writeHead(503).end();
        return;
      }
      const nonce = randomBytes(18).toString('base64');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; script-src 'nonce-" +
          nonce +
          "'; style-src 'unsafe-inline'; " +
          "connect-src 'self' http://127.0.0.1:" +
          (port - 1) +
          "; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
      );
      res.end(html.replace(placeholder, nonce));
    });
  },
};

process.env.PUBLIC_ECHO = process.env.TRAYAS_ECHO === '0' ? '0' : '1';
const server = await dev({
  server: { host: '127.0.0.1', port },
  devToolbar: { enabled: false },
  vite: {
    optimizeDeps: { entries: ['src/**/*.{astro,ts}'] },
    plugins: [dashboard],
    server: {
      ...(config.comments && /^[1-9][0-9]{0,4}$/.test(process.env.TRAYAS_ARTALK_PORT || '')
        ? {
            proxy: {
              '/artalk': {
                target: 'http://127.0.0.1:' + process.env.TRAYAS_ARTALK_PORT,
                configure(proxy) {
                  proxy.on('proxyReq', (req) => req.removeHeader('authorization'));
                },
              },
            },
          }
        : {}),
      watch: { ignored: ['**/.astro/**'] },
    },
  },
});
if (server.address.port !== port) {
  await server.stop();
  throw Error('Echo requires 127.0.0.1:' + port);
}
