import fs from 'node:fs'
const [, , column, slug] = process.argv
const ids = [...fs.readFileSync('src/data/columns.ts','utf8').matchAll(/^    id: '([a-z-]+)'/gm)].map(m => m[1])
if (!ids.includes(column) || !slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
  console.error('Usage: npm run new -- harness my-first-post\nColumns: ' + ids.join(', '))
  process.exit(1)
}
const paths = ['blog', 'en/blog'].map(dir => 'src/content/' + dir + '/' + column + '/' + slug + '.md')
if (paths.some(p => fs.existsSync(p))) throw new Error('A matching post already exists. Choose another slug.')
for (const [i, path] of paths.entries()) {
  fs.mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true })
  fs.writeFileSync(path, [
    '---', 'title: "' + (i ? 'Your title' : '文章标题') + '"', 'description: ""',
    'date: ' + new Date().toISOString().slice(0,10), 'column: ' + column,
    'tags: []', 'draft: true', '---', '',
  ].join('\n'), {flag:'wx'})
  console.log(path)
}