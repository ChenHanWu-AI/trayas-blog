// Node entry points (CLI and MCP) must use the same definitions as Astro.
// Load only fixed repository modules, once per process, even when launched elsewhere.
import { execFileSync } from 'node:child_process';

const script = `
  import { seriesDefinitions, chapterOrders } from './src/lib/series-defs.mjs'
  import { chapters, SERIES_ID } from './src/data/claude-code-series.ts'
  import { COLUMN_IDS } from './src/data/columns.ts'
  import { config } from './site.config.mjs'
  console.log(JSON.stringify({
    outlines: chapterOrders(seriesDefinitions({ id: SERIES_ID, chapters })), origin: config.url, series: SERIES_ID, orders: chapters.map(c => c.order), columns: COLUMN_IDS
  }))
`;

export const plan = JSON.parse(
  execFileSync(
    process.execPath,
    [
      '--disable-warning=ExperimentalWarning',
      '--experimental-strip-types',
      '--input-type=module',
      '-e',
      script,
    ],
    { cwd: new URL('../../', import.meta.url), encoding: 'utf8' },
  ),
);
