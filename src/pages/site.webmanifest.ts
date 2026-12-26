import { config } from '../../site.config.mjs';
export const GET = () =>
  Response.json({
    name: config.name,
    short_name: config.name,
    description: config.zh,
    start_url: '/',
    display: 'standalone',
    background_color: '#fff',
    theme_color: '#0d1117',
    icons: [192, 512].map((n) => ({ src: '/icon-' + n + '.png', sizes: n + 'x' + n, type: 'image/png' })),
  });
