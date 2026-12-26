import { config } from '../../site.config.mjs';
export const GET = () =>
  new Response(
    'User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /stats/\nDisallow: /hit\nDisallow: /artalk/api/\nSitemap: ' +
      config.url +
      '/sitemap-index.xml\n',
  );
