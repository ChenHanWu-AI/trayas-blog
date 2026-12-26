import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  copyFileSync,
  existsSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const dir = mkdtempSync(join(tmpdir(), 'trayas-new-'));
const run = (...args) =>
  spawnSync(process.execPath, [resolve('scripts/new.mjs'), ...args], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 5000,
  });
try {
  mkdirSync(join(dir, 'src/data'), { recursive: true });
  copyFileSync('src/data/columns.ts', join(dir, 'src/data/columns.ts'));
  const help = run('--help');
  assert.equal(help.status, 0);
  const column = help.stdout.split(': ').at(-1).split(',')[0].trim();
  for (const slug of ['../outside', 'nul', 'a--b', 'COM1']) assert.equal(run(column, slug).status, 1);
  assert.equal(run(column, 'x'.repeat(252), '--dry-run').status, 0);
  assert.equal(run(column, 'x'.repeat(253), '--dry-run').status, 1);
  const preview = run(column, 'test-note', '--dry-run');
  assert.equal(preview.status, 0);
  assert(!existsSync(join(dir, 'src/content')));
  const blocked = join(dir, 'src/content/en');
  mkdirSync(join(dir, 'src/content'), { recursive: true });
  writeFileSync(blocked, 'existing');
  assert.equal(run(column, 'test-note').status, 1);
  assert(!existsSync(join(dir, 'src/content/blog', column, 'test-note.md')));
  assert.equal(readFileSync(blocked, 'utf8'), 'existing');
  rmSync(blocked);
  const result = run(column, 'test-note');
  assert.equal(result.status, 0);
  assert.equal(result.stdout, preview.stdout);
  const paths = result.stdout
    .trim()
    .split(/\r?\n/)
    .map((path) => join(dir, path));
  assert.equal(paths.length, 2);
  const drafts = paths.map((path) => readFileSync(path, 'utf8'));
  for (const draft of drafts) assert.match(draft, /^draft: true$/m);
  assert.equal(drafts[0].match(/^date:.+$/m)[0], drafts[1].match(/^date:.+$/m)[0]);
  rmSync(paths[0]);
  assert.equal(run(column, 'test-note').status, 1);
  assert(!existsSync(paths[0]));
  assert.equal(readFileSync(paths[1], 'utf8'), drafts[1]);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
