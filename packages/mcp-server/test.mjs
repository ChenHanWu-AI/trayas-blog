import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { listen } from './http.mjs'
import { loadCatalog } from './catalog.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
async function connect(t, transport) {
  const client = new Client({ name: 'trayas-tests', version: '1' })
  t.after(() => client.close())
  await client.connect(transport)
  return client
}

async function query(client, name, args = {}) {
  const result = await client.callTool({ name, arguments: args })
  assert(!result.isError, result.content[0].text)
  assert.deepEqual(result.structuredContent, JSON.parse(result.content[0].text))
  return result.structuredContent
}

test('Streamable HTTP serves the real build and restricts access', async t => {
  const server = listen(0)
  t.after(() => server.close())
  await once(server, 'listening')
  const url = new URL('http://127.0.0.1:' + server.address().port + '/mcp')
  const client = await connect(t, new StreamableHTTPClientTransport(url))
  assert.equal((await client.listTools()).tools.length, 10)
  const catalog = await loadCatalog()
  for (const lang of ['zh', 'en']) {
    const post = catalog[lang].articles[0]
    const result = await query(client, 'list_columns', {lang})
    assert.equal(result.total, catalog[lang].columns.length)
    if (post) {
      const item = await query(client, 'get_article', {lang, id: post.id})
      assert.equal(item.url, post.url)
      assert(post.text.startsWith(item.text))
    }
  }
  assert.equal((await fetch(url)).status, 405)
  assert.equal((await fetch(url, {method:'POST', headers:{origin:'https://outside.invalid'}})).status, 403)
})

test('stdio exercises every tool, paging, invalid input and live withdrawals', async t => {
  const tmp = mkdtempSync(join(root, '.test-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }))
  const dir = join(tmp, 'packages/mcp-server')
  mkdirSync(dir, { recursive: true })
  mkdirSync(join(tmp, 'dist'))
  for (const name of ['articles','catalog','navigation','references','related','search','server','service','tools']) {
    copyFileSync(join(root, name + '.mjs'), join(dir, name + '.mjs'))
  }
  const id = 'notes/intro'
  const data = { version: 1 }
  const file = join(tmp, 'dist/mcp-index.json')
  for (const lang of ['zh','en']) {
    const post = { id, lang, column:'notes', url:'https://example.org/' + lang + '/' + id,
      title: lang === 'zh' ? '导论' : 'Intro', text:'🌱Hello', summary:'demo', tags:['AI'],
      series:'demo', order:0, related:[1], solutions:['shop'], sources:[{title:'ref', url:'https://example.org/'}] }
    data[lang] = { columns:[{id:'notes'}], series:{id:'demo'}, solutions:[{id:'shop', platforms:['mall']}],
      articles:[post, {...post,id:'notes/next',title:'Next',order:1,related:[],solutions:[]}] }
  }
  writeFileSync(file, JSON.stringify(data))
  const c = await connect(t, new StdioClientTransport({ command:process.execPath, args:[join(dir,'server.mjs')], cwd:root }))
  const call = (name, args) => query(c, name, args)
  const tools = (await c.listTools()).tools
  assert.equal(tools.length, 10)
  assert(tools.every(tool => tool.annotations.readOnlyHint))
  assert.equal((await c.listResources()).resources.length, 2)
  const resource = await c.readResource({uri:'trayas://catalog/en'})
  assert.equal(JSON.parse(resource.contents[0].text)[0].title,'Intro')
  assert.equal((await call('search_articles',{query:'导论'})).items[0].id,id)
  assert.equal((await call('search_articles',{query:'hello',limit:1})).nextOffset,1)
  assert.equal((await call('get_article',{id,length:1})).text,'🌱')
  assert.equal((await call('get_article',{id,offset:1})).text,'Hello')
  assert.equal((await call('get_translation',{id})).title,'Intro')
  assert.equal((await call('list_columns')).items[0].count,2)
  assert.equal((await call('list_series')).series[0].chapters.total,2)
  assert.equal((await call('get_chapter',{series:'demo',order:0})).id,id)
  assert.equal((await call('get_related_articles',{id})).items[0].id,'notes/next')
  assert.equal((await call('get_sources',{id})).items[0].title,'ref')
  assert.equal((await call('list_solutions',{platform:'mall'})).total,1)
  assert.equal((await call('get_solution',{id:'shop'})).articles.total,1)
  for (const args of [{id:'../etc'}, {id:'notes/draft'}, {id,length:16001}, {id,lang:'de'}, {id,offset:-1}]) {
    assert((await c.callTool({name:'get_article',arguments:args})).isError)
  }
  for (const lang of ['zh','en']) data[lang].articles = []
  writeFileSync(file, JSON.stringify(data))
  assert.equal((await call('search_articles',{query:'hello'})).total,0)
  assert((await c.callTool({name:'get_article',arguments:{id}})).isError)
  writeFileSync(file, '{}')
  assert((await c.callTool({name:'list_columns',arguments:{}})).isError)
})
