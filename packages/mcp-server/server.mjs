import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './service.mjs';
import { loadCatalog } from './catalog.mjs';

await loadCatalog();
if (process.argv.length === 2) {
  await createServer().connect(new StdioServerTransport());
} else if (process.argv.length === 3 && process.argv[2] === '--http') {
  const { listen } = await import('./http.mjs');
  const port = Number(process.env.MCP_PORT ?? 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid MCP_PORT');
  listen(port).on('listening', () => console.error('MCP http://127.0.0.1:' + port + '/mcp'));
} else throw new Error('Usage: node server.mjs [--http]');
