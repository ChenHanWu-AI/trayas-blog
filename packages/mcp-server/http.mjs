import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import { createServer } from './service.mjs';

export function listen(port) {
  const host = '127.0.0.1';
  const app = createMcpExpressApp({ host });
  app.disable('x-powered-by');
  app.post('/mcp', async (req, res) => {
    const origin = req.headers.origin;
    if (origin !== undefined && origin !== 'http://' + host + ':' + req.socket.localPort) {
      return res.sendStatus(403);
    }
    const server = createServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch {
      if (!res.headersSent) res.sendStatus(500);
      else res.end();
    }
  });
  app.all('/mcp', (_req, res) => res.set('Allow', 'POST').sendStatus(405));
  return app.listen(port, host);
}
