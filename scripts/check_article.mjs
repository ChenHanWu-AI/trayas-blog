import { articleId } from '../src/lib/article-id.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { verifyBuild } from './build_record.mjs'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { load } from 'js-yaml'
import { pairErrors } from '../src/lib/pairs.mjs'
import { config } from '../site.config.mjs'

const read = path => readFileSync(path, 'utf8')
const prefixes = ['', 'en/']

// Load the same TypeScript definitions Astro uses without duplicating the chapter list.
// Early Node 22 releases require the strip-types flag at process start.
function catalog() {
  const script = `
    import { chapters, SERIES_ID } from './src/data/claude-code-series.ts'
    import { COLUMN_IDS } from './src/data/columns.ts'
    console.log(JSON.stringify({ series: SERIES_ID, orders: chapters.map(c => c.order), columns: COLUMN_IDS }))
  `
  return JSON.parse(execFileSync(process.execPath, [
    '--disable-warning=ExperimentalWarning', '--experimental-strip-types', '--input-type=module', '-e', script,
  ], { encoding: 'utf8' }))
}

function checkMetadata(path, data, plan) {
  assert(plan.columns.includes(data.column), path + ': unknown column')
  for (const key of ['date', 'updated']) {
    if (key === 'updated' && data[key] === undefined) continue
    const value = data[key]
    assert((value instanceof Date || typeof value === 'string') && Number.isFinite(+new Date(value)), path + ': invalid ' + key)
  }
  if (data.updated !== undefined) assert(new Date(data.updated) >= new Date(data.date), path + ': updated precedes date')
  if (data.series !== undefined) {
    assert.equal(data.series, plan.series, path + ': unknown series')
    assert(plan.orders.includes(data.order), path + ': unknown chapter order')
  }
  for (const key of ['tags', 'relatedChapters', 'solutions']) {
    if (data[key] !== undefined) assert(Array.isArray(data[key]), path + ': expected array for ' + key)
  }
  for (const order of data.relatedChapters ?? []) {
    assert(plan.orders.includes(order), path + ': unknown related chapter ' + order)
  }
  const solutions = data.solutions ?? []
  assert.equal(new Set(solutions).size, solutions.length, path + ': duplicate solution')
  const files = readdirSync('src/data/solutions')
  for (const slug of solutions) {
    assert(typeof slug === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && files.includes(slug + '.yaml'),
      path + ': unknown solution ' + slug)
  }
}

function inspectPair(id, mode) {
  const plan = catalog()
  const drafts = []
  const [zh, en] = prefixes.map(prefix => {
    const path = 'src/content/' + prefix + 'blog/' + id + '.md'
    const source = read(path)
    const parts = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source)
    assert(parts, path + ': missing frontmatter')
    const data = load(parts[1])
    assert.equal(data.column, id.split('/')[0], path + ': wrong column')
    assert(data.draft === undefined || typeof data.draft === 'boolean', path + ': invalid draft flag')
    drafts.push(data.draft ?? false)
    const body = source.slice(parts[0].length).trim().replaceAll('\r\n', '\n')
    if (mode !== 'withdrawn') {
      checkMetadata(path, data, plan)
      assert(data.title?.trim() && !['文章标题', 'Your title'].includes(data.title.trim()), path + ': fill title')
      assert(body, path + ': empty body')
    }
    // Reuse the production glossary validator, including for unpublished pairs.
    return { id, body, data: { ...data, draft: false } }
  })
  assert.equal(drafts[0], drafts[1], id + ': inconsistent draft flags')
  if (mode) assert.equal(drafts[0], mode === 'withdrawn', id + ': unexpected publication state')
  if (mode === 'withdrawn') return [zh, en]
  const errors = pairErrors([zh], [en])
  assert(!errors.length, errors.join('\n'))
  for (const key of ['series', 'order', 'commentKey']) {
    assert.equal(zh.data[key], en.data[key], id + ': mismatch in ' + key)
  }
  for (const key of ['solutions', 'relatedChapters']) {
    assert.deepEqual([...(zh.data[key] ?? [])].sort(), [...(en.data[key] ?? [])].sort(), id + ': mismatch in ' + key)
  }
  assert.equal(Boolean(zh.data.series), zh.data.order !== undefined, id + ': series and order must be paired')
  if (zh.data.series) {
    assert(Number.isInteger(zh.data.order) && zh.data.order >= 0, id + ': chapter order required')
    assert(zh.data.commentKey?.trim(), id + ': chapter commentKey required')
  }
  return [zh, en]
}

async function inspectBuild(id, mode, posts) {
  if (mode === 'release') {
    assert(!/(^|\.)example\.com$/i.test(new URL(config.url).hostname), 'Replace example.com before release')
  }
  const { pageMetadata } = await import('../astro.config.mjs')
  const visible = mode !== 'withdrawn'
  const paths = prefixes.map(prefix => '/' + prefix + id + '/')
  const sitemap = read('dist/sitemap-0.xml')
  const catalog = JSON.parse(read('dist/mcp-index.json'))
  for (const [i, prefix] of prefixes.entries()) {
    const base = 'dist/' + prefix
    const url = config.url + paths[i]
    const page = 'dist' + paths[i] + 'index.html'
    const rss = read(base + 'rss.xml').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    const fulltext = read(base + 'llms-full.txt').replaceAll('\r\n', '\n')
    const checks = {
      llms: read(base + 'llms.txt').includes('](' + url + ')'),
      MCP: catalog[i ? 'en' : 'zh'].articles.some(a => a.id === id),
      page: existsSync(page),
      sitemap: sitemap.includes('<loc>' + url + '</loc>'),
      search: JSON.parse(read(base + 'search-index.json')).some(post => post.url === paths[i]),
      RSS: rss.includes('<link>' + url + '</link>'),
      fulltext: fulltext.split('\n').includes('- URL: ' + url),
    }
    for (const [key, found] of Object.entries(checks)) {
      assert.equal(found, visible, url + ': unexpected visibility in ' + key)
    }
    const { data, body } = posts[i]
    if (data.series === 'claude-code' && Number.isInteger(data.order)) {
      const reader = '/' + prefix + 'series/claude-code/' + String(data.order).padStart(2, '0') + '/'
      const file = 'dist' + reader + 'index.html'
      assert.equal(existsSync(file), visible, reader + ': unexpected reader visibility')
      if (visible) assert.equal(pageMetadata(read(file)).canonical, url, reader)
    }
    if (!visible) continue
    const marker = '## ' + data.title.trim() + '\n\n- URL: ' + url + '\n'
    const start = fulltext.indexOf(marker)
    assert(start >= 0, url + ': stale full-text title')
    const section = fulltext.slice(start + marker.length)
    const bodyStart = section.indexOf('\n\n')
    assert(bodyStart >= 0 && section.slice(bodyStart).trimStart().startsWith(body), url + ': stale full-text export')
    const meta = pageMetadata(read(page))
    assert.equal(meta.canonical, url, 'Wrong canonical for ' + url)
    assert(!meta.noindex, url + ': noindex')
    for (const [j, lang] of ['zh-CN', 'en'].entries()) {
      assert(meta.links.some(link => link.lang === lang && link.url === config.url + paths[j]), url + ': hreflang ' + lang)
    }
  }
  verifyBuild()
}

try {
  const [id, mode, ...extra] = process.argv.slice(2)
  assert(!extra.length && articleId.test(id)
    && [undefined, 'visible', 'withdrawn', 'release'].includes(mode),
    'Usage: npm run check:article -- COLUMN/SLUG [visible | withdrawn | release]')
  const posts = inspectPair(id, mode)
  if (mode) await inspectBuild(id, mode, posts)
  console.log(id, mode ?? 'source pair', 'OK')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
