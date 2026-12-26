// Exercise the documented workflows in a disposable fork. Never deploy or call an LLM.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { dump, load } from 'js-yaml';

for (const name of ['setup', 'author', 'translate', 'seo', 'audit', 'publish']) {
  const folder = '.agents/skills/blog-' + name;
  const spec = readFileSync(folder + '/SKILL.md', 'utf8').split(/\r?\n---\r?\n/)[0];
  const meta = load(spec);
  assert.equal(meta.name, 'blog-' + name);
  assert(meta.description.trim());
  assert(
    load(readFileSync(folder + '/agents/openai.yaml', 'utf8')).interface.default_prompt.includes(
      '$' + meta.name,
    ),
  );
}

// Keep node_modules resolution in the parent project, but never share dist or content.
mkdirSync('.astro', { recursive: true });
const cwd = mkdtempSync(resolve('.astro/skill-test-'));
const path = (file) => join(cwd, file);
const read = (file) => readFileSync(path(file), 'utf8');
const write = (file, value) => writeFileSync(path(file), value);
function run(script, args = [], { input, failure } = {}) {
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd,
    input,
    encoding: 'utf8',
    timeout: 120000,
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
  });
  if (r.error) throw r.error;
  if (failure) {
    assert.equal(r.status, 1, script);
    assert.match(r.stderr + r.stdout, failure);
  } else assert.equal(r.status, 0, r.stderr + r.stdout.slice(-600));
  return r.stdout;
}
const build = () => run(resolve('node_modules/astro/astro.js'), ['build']);
try {
  for (const dir of ['src', 'public', 'scripts', 'package.json', 'astro.config.mjs', 'tsconfig.json']) {
    cpSync(dir, path(dir), { recursive: true });
  }
  const starter = read('scripts/fixtures/setup.mjs');
  write('site.config.mjs', starter);
  const answers = 'https://notes.example.org\nNotes\nAuthor\n笔记\nNotes\n';
  run('scripts/setup.mjs', ['--en'], { input: answers + 'n\n' });
  assert.equal(read('site.config.mjs'), starter);
  run('scripts/setup.mjs', [], { input: answers + 'y\n' });
  const custom = read('site.config.mjs');
  assert(custom.includes('https://notes.example.org'));
  console.log('blog-setup OK: cancel and configure');

  const column = run('scripts/new.mjs', ['--help']).split(': ').at(-1).split(',')[0].trim();
  const slug = 'skill-' + cwd.slice(-6).toLowerCase();
  const id = column + '/' + slug;
  const pair = (mode, failure) => run('scripts/check_article.mjs', mode ? [id, mode] : [id], { failure });
  const files = run('scripts/new.mjs', [column, slug, '--dry-run']).trim().split(/\r?\n/);
  assert.equal(files.length, 2);
  assert(files.every((f) => !existsSync(path(f))));
  run('scripts/new.mjs', [column, slug]);
  assert(files.every((f) => read(f).includes('draft: true')));
  run('scripts/new.mjs', [column, slug], { failure: /already exists/ });
  pair(null, /fill title/);
  console.log('blog-author OK: preview, drafts and overwrite guard');

  const taxonomy = load(read('src/data/solution-taxonomy.yaml'));
  const industry = Object.keys(taxonomy.industries)[0];
  const scenario = Object.keys(taxonomy.scenarios)[0];
  const project = industry && scenario ? 'project-' + slug : null;
  if (project) {
    mkdirSync(path('src/data/solutions'), { recursive: true });
    write(
      'src/data/solutions/' + project + '.yaml',
      dump({
        title: { zh: '测试项目 ' + slug, en: 'Test project ' + slug },
        summary: { zh: '测试摘要', en: 'Test summary' },
        industry,
        scenario,
      }),
    );
  }
  const [tags] = JSON.parse(read('src/data/tag-pairs.json'));
  function fill(i, draft, tag = tags?.[i]) {
    const title = ['验证笔记', 'Verification notes'][i];
    const meta = { column, title, description: title, date: '2026-01-01', draft, tags: tag ? [tag] : [] };
    if (project && !draft) meta.solutions = [project];
    meta.sources = [{ title: 'Test source', url: 'https://notes.example.org/reference' }];
    write(files[i], '---\n' + dump(meta) + '---\n\n' + title + '\n');
  }
  fill(0, true);
  fill(1, true, 'wrong-' + slug);
  pair(null, /英文标签/);
  fill(1, true);
  pair();
  const drafts = files.map(read);
  for (const [extra, error] of [
    ['series: claude-code\norder: 999\ncommentKey: test-999', /unknown chapter order/],
    ['solutions: [unknown-' + slug + ']', /unknown solution/],
    ['relatedChapters: [999]', /unknown related chapter/],
    ['updated: 2000-01-01', /updated precedes date/],
  ]) {
    files.forEach((f, i) => write(f, drafts[i].replace('draft: true', 'draft: true\n' + extra)));
    pair(null, error);
  }
  files.forEach((f, i) => write(f, drafts[i]));
  fill(0, false);
  pair(null, /inconsistent draft/);
  fill(1, false);
  console.log('blog-translate OK: glossary and publication parity');

  write('site.config.mjs', starter);
  pair('release', /example.com/);
  write('site.config.mjs', custom);
  // Single-article checks and Astro must reject the same mismatched pair.
  const { plan } = await import('../src/lib/site-plan.mjs');
  if (plan.orders.length) {
    const english = read(files[1]);
    write(
      files[1],
      english.replace('draft: false', 'draft: false\nrelatedChapters: [' + plan.orders[0] + ']'),
    );
    pair(null, /mismatch in relatedChapters/);
    run(resolve('node_modules/astro/astro.js'), ['build'], { failure: /mismatch in relatedChapters/ });
    write(files[1], english);
  }
  build();
  pair('visible');
  const catalogFile = 'dist/mcp-index.json';
  const clean = read(catalogFile);
  const altered = JSON.parse(clean);
  altered.en.columns[0].url = altered.zh.columns[0].url;
  write(catalogFile, JSON.stringify(altered));
  pair('visible', /invalid column URL/);
  run('scripts/check.mjs', [], { failure: /invalid column URL/ });
  write(catalogFile, clean);
  for (const lang of ['zh', 'en']) {
    const entry = JSON.parse(read('dist/mcp-index.json'))[lang].articles.find((a) => a.id === id);
    if (project) {
      assert.deepEqual(entry.solutions, [project]);
      const list = JSON.parse(read('dist/mcp-index.json'))[lang].solutions;
      assert(list.some((s) => s.id === project && s.title.includes(slug)));
    }
    assert.equal(entry.sources[0].url, 'https://notes.example.org/reference');
  }
  run('scripts/check_sitemap.mjs');
  const article = 'dist/en/' + id + '/index.html';
  const html = read(article);
  write(article, html.replace('hreflang="zh-CN"', 'hreflang="invalid"'));
  pair('visible', /hreflang/);
  write(article, html);
  console.log('blog-seo OK: reciprocal alternates and sitemap');

  run('scripts/check.mjs');
  const robots = read('dist/robots.txt');
  write('dist/robots.txt', '');
  run('scripts/check.mjs', [], { failure: /robots.txt sitemap origin/ });
  write('dist/robots.txt', robots);
  console.log('blog-audit OK: site integrity and broken robots detection');

  pair('release');
  const original = read(files[0]);
  write(files[0], original.replace('title: 验证笔记', 'title: 修改标题'));
  pair('release', /stale full-text title/);
  write(files[0], original.trimEnd().slice(0, -1) + '\n');
  pair('release', /Stale source|stale full-text/);
  write(files[0], original + 'Unbuilt revision');
  pair('release', /stale full-text/);
  write(files[0], original);
  write(article, html.replaceAll('Verification notes', 'Changed HTML'));
  pair('release', /Stale output/);
  write(article, html);
  const full = 'dist/llms-full.txt';
  const exported = read(full);
  write(full, exported.replace(/验证笔记(?=\s*### 参考来源)/, 'Changed body') + '\n验证笔记\n');
  pair('release', /stale full-text export/);
  write(full, exported);
  fill(0, true);
  fill(1, true);
  pair('withdrawn', /unexpected visibility/);
  build();
  pair('withdrawn');
  assert(!read('dist/mcp-index.json').includes(slug), 'withdrawn post leaked into MCP');
  run('scripts/check.mjs');
  const index = 'dist/en/llms.txt';
  const cleanIndex = read(index);
  write(index, cleanIndex + '\n- [Old](https://notes.example.org/en/' + id + '/)\n');
  pair('withdrawn', /visibility in llms/);
  write(index, cleanIndex);
  write(full, read(full) + '\n验证笔记\n');
  pair('withdrawn', /Stale output/);
  run('scripts/check.mjs', [], { failure: /Stale output/ });
  console.log('blog-publish OK: domain guard, publish, stale build and withdrawal');
} finally {
  rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
}
