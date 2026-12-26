import { articleId } from '../src/lib/article-id.mjs';
import fs from 'node:fs';
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const [column, slug] = args.filter((arg) => arg !== '--dry-run');
const ids = [...fs.readFileSync('src/data/columns.ts', 'utf8').matchAll(/^    id: '([a-z-]+)'/gm)].map(
  (m) => m[1],
);
if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(slug)) {
  console.error('Reserved filename / Windows 保留文件名，请更换 slug');
  process.exit(1);
}
if (args.includes('--help')) {
  console.log('npm run new -- <column> <slug> [--dry-run]\nColumns / 栏目: ' + ids.join(', '));
  process.exit(0);
}
if (
  args.length !== (dryRun ? 3 : 2) ||
  !ids.includes(column) ||
  !slug ||
  !articleId.test(column + '/' + slug)
) {
  console.error('Usage: npm run new -- harness my-first-post\nColumns: ' + ids.join(', '));
  process.exit(1);
}
const paths = ['blog', 'en/blog'].map((dir) => 'src/content/' + dir + '/' + column + '/' + slug + '.md');
if (paths.some((p) => fs.existsSync(p)))
  throw new Error('A matching post already exists. Choose another slug.');
if (dryRun) {
  console.log(paths.join('\n'));
  process.exit(0);
}
const now = new Date();
const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
  .map((v) => String(v).padStart(2, '0'))
  .join('-');
for (const path of paths) fs.mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true });
const created = [];
try {
  for (const [i, path] of paths.entries()) {
    const fd = fs.openSync(path, 'wx');
    created.push(path);
    try {
      fs.writeFileSync(
        fd,
        [
          '---',
          'title: "' + (i ? 'Your title' : '文章标题') + '"',
          'description: ""',
          'date: ' + date,
          'column: ' + column,
          'tags: []',
          'draft: true',
          '---',
          '',
        ].join('\n'),
      );
    } finally {
      fs.closeSync(fd);
    }
  }
} catch (error) {
  for (const file of created) fs.rmSync(file, { force: true });
  throw error;
}
console.log(paths.join('\n'));
