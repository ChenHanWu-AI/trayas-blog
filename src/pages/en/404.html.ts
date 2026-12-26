import { config } from '../../../site.config.mjs';
export const GET = () =>
  new Response(
    `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Page not found</title><meta name="robots" content="noindex">
<link rel="canonical" href="${config.url}/en/404.html">
<style>body{max-width:34rem;margin:15vh auto;padding:1rem;font:18px/1.7 system-ui;color-scheme:light dark}h1{font-size:4rem;margin:0}a{margin-right:1rem}</style></head>
<body><h1>404</h1><p>This page has moved or does not exist.</p>
<nav><a href="/en/">Home</a><a href="/en/posts/">All articles</a><a href="/en/about/">About</a><a href="/">中文站</a></nav></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
