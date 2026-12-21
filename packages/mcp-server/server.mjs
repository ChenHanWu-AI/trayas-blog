import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createServer } from './service.mjs'
import { loadCatalog } from './catalog.mjs'

await loadCatalog()
await createServer().connect(new StdioServerTransport())
