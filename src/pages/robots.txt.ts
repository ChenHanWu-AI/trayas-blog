import { config } from '../../site.config.mjs';
export const GET = () => new Response('User-agent: *\nAllow: /\nSitemap: ' + config.url + '/sitemap-index.xml\n');