import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'trayas-setup-'));
const file = join(dir, 'site.config.mjs');
const fixture = readFileSync('scripts/fixtures/setup.mjs', 'utf8');
const run = (input) =>
  spawnSync(process.execPath, [resolve('scripts/setup.mjs'), '--en'], {
    cwd: dir,
    input,
    encoding: 'utf8',
    timeout: 5000,
  });
try {
  writeFileSync(file, fixture);
  for (const invalid of [
    'https://host/path/..',
    'https://host/./',
    'ftp://host',
    'https://host/path',
    'https://host/?x',
    'https://user@host',
    '',
  ]) {
    assert.equal(run(invalid + '\n').status, 1);
  }
  const data = 'https://notes.example.org/\n小站 $&\nO\'Neil\n读书笔记\nA "quote" and a backslash \\\n';
  const customized = fixture.replace('Trayas AI', 'My Notes');
  writeFileSync(file, customized);
  assert.equal(run(data + 'y\n').status, 1);
  assert.equal(readFileSync(file, 'utf8'), customized);
  writeFileSync(file, fixture);
  assert.equal(run(data + 'n\n').status, 0);
  assert.equal(readFileSync(file, 'utf8'), fixture);
  const saved = run(data + 'y\n');
  assert.equal(saved.status, 0, saved.stderr);
  const { config } = await import(pathToFileURL(file));
  assert.equal(config.url, 'https://notes.example.org');
  assert.equal(config.logo, '');
  assert.equal(config.name, '小站 $&');
  assert.equal(config.author, "O'Neil");
  assert.equal(config.en, 'A "quote" and a backslash \\');
  const after = readFileSync(file, 'utf8');
  assert.equal(run(data + 'y\n').status, 1);
  assert.equal(readFileSync(file, 'utf8'), after);
  console.log('Setup checks passed');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
